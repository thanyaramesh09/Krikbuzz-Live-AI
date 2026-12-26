import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import {
  applyDelivery,
  buildScoreSnapshot,
  createInningsState,
  generateRealisticDelivery,
  getOpenOver,
  scorePredictionPoints,
} from '../src/shared/scoring.js';
import type {
  AuthUser,
  BallMessage,
  Bucket,
  ChatMessageDTO,
  HighlightItem,
  InningsSummary,
  LeaderboardEntry,
  MatchStateInternal,
  PredictionRecord,
  Role,
} from '../src/shared/types.js';

export interface DbUserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  role: Role;
  created_at: string;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = process.env.DB_PATH || path.join(DATA_DIR, 'krikbuzz.db');
export const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('busy_timeout = 5000');
db.pragma('foreign_keys = ON');

// Schema matching Krikbuzz Live specification
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'fan' CHECK (role IN ('fan', 'admin')),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );

  CREATE TABLE IF NOT EXISTS matches (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    status TEXT NOT NULL,
    last_seq INTEGER NOT NULL DEFAULT 0,
    cycle INTEGER NOT NULL DEFAULT 1,
    state_json TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );

  CREATE TABLE IF NOT EXISTS balls (
    match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
    seq INTEGER NOT NULL,
    cycle INTEGER NOT NULL,
    innings INTEGER NOT NULL,
    over_no INTEGER NOT NULL,
    ball_no INTEGER NOT NULL,
    is_legal INTEGER NOT NULL DEFAULT 1,
    batter TEXT NOT NULL,
    bowler TEXT NOT NULL,
    runs_bat INTEGER NOT NULL,
    extra_type TEXT,
    extra_runs INTEGER NOT NULL DEFAULT 0,
    total_runs INTEGER NOT NULL,
    wicket_json TEXT,
    label TEXT NOT NULL,
    score_json TEXT NOT NULL,
    commentary TEXT,
    commentary_lang_json TEXT,
    sent_at INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (match_id, seq)
  );

  CREATE INDEX IF NOT EXISTS idx_balls_match_cycle ON balls(match_id, cycle, innings, over_no);

  CREATE TABLE IF NOT EXISTS predictions (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
    cycle INTEGER NOT NULL,
    innings INTEGER NOT NULL,
    over_no INTEGER NOT NULL,
    bucket TEXT NOT NULL CHECK (bucket IN ('0-5', '6-10', '11+')),
    actual_runs INTEGER,
    points INTEGER,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (user_id, match_id, cycle, innings, over_no)
  );

  CREATE TABLE IF NOT EXISTS chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    text TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );

  CREATE INDEX IF NOT EXISTS idx_chat_match ON chat_messages(match_id, id DESC);

  CREATE TABLE IF NOT EXISTS innings_summaries (
    match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
    cycle INTEGER NOT NULL,
    innings INTEGER NOT NULL,
    summary_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    PRIMARY KEY (match_id, cycle, innings)
  );

  CREATE TABLE IF NOT EXISTS ai_cache (
    cache_key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_config (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_users_created_at ON users(created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_predictions_match_user ON predictions(match_id, user_id);
`);

export interface DbMetrics {
  lastDbQueryMs: number;
  avgDbQueryMs: number;
}

const dbTimings: number[] = [];
export function recordDbTiming(ms: number) {
  dbTimings.push(ms);
  if (dbTimings.length > 100) dbTimings.shift();
}
export function getDbMetrics(): DbMetrics {
  if (dbTimings.length === 0) return { lastDbQueryMs: 0, avgDbQueryMs: 0 };
  const last = dbTimings[dbTimings.length - 1];
  const avg = dbTimings.reduce((a, b) => a + b, 0) / dbTimings.length;
  return { lastDbQueryMs: Number(last.toFixed(2)), avgDbQueryMs: Number(avg.toFixed(2)) };
}

// Prepared statements
const stmtGetMatch = db.prepare('SELECT * FROM matches WHERE id = ?');
const stmtUpsertMatch = db.prepare(`
  INSERT INTO matches (id, title, status, last_seq, cycle, state_json, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET
    title = excluded.title,
    status = excluded.status,
    last_seq = excluded.last_seq,
    cycle = excluded.cycle,
    state_json = excluded.state_json,
    updated_at = excluded.updated_at
`);
const stmtInsertBall = db.prepare(`
  INSERT INTO balls (
    match_id, seq, cycle, innings, over_no, ball_no, is_legal,
    batter, bowler, runs_bat, extra_type, extra_runs, total_runs,
    wicket_json, label, score_json, commentary, commentary_lang_json, sent_at, created_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
const stmtUpdateCommentary = db.prepare(`
  UPDATE balls SET commentary = ?, commentary_lang_json = ? WHERE match_id = ? AND seq = ?
`);
const stmtBallsAfter = db.prepare(`
  SELECT * FROM balls WHERE match_id = ? AND seq > ? ORDER BY seq ASC LIMIT ?
`);
const stmtGetBallBySeq = db.prepare(`
  SELECT * FROM balls WHERE match_id = ? AND seq = ?
`);
const stmtLastSeq = db.prepare('SELECT last_seq FROM matches WHERE id = ?');

export function rowToBall(row: Record<string, unknown>): BallMessage {
  return {
    type: 'ball',
    seq: Number(row.seq),
    matchId: String(row.match_id),
    cycle: Number(row.cycle),
    innings: Number(row.innings) as 1 | 2,
    over: Number(row.over_no),
    ball: Number(row.ball_no),
    isLegal: Boolean(row.is_legal),
    batter: String(row.batter),
    bowler: String(row.bowler),
    runsBat: Number(row.runs_bat),
    extra: (row.extra_type ? String(row.extra_type) : null) as BallMessage['extra'],
    extraRuns: Number(row.extra_runs),
    totalRuns: Number(row.total_runs),
    wicket: row.wicket_json ? JSON.parse(String(row.wicket_json)) : null,
    label: String(row.label),
    score: JSON.parse(String(row.score_json)),
    commentary: row.commentary ? String(row.commentary) : null,
    commentaryLang: row.commentary_lang_json ? JSON.parse(String(row.commentary_lang_json)) : undefined,
    sentAt: Number(row.sent_at),
    createdAt: String(row.created_at),
  };
}

export function getMatchRow(matchId: string): { id: string; lastSeq: number; cycle: number; status: string; state: MatchStateInternal; updatedAt: string } | null {
  const t0 = performance.now();
  const row = stmtGetMatch.get(matchId) as Record<string, unknown> | undefined;
  recordDbTiming(performance.now() - t0);
  if (!row) return null;
  return {
    id: String(row.id),
    lastSeq: Number(row.last_seq),
    cycle: Number(row.cycle),
    status: String(row.status),
    state: JSON.parse(String(row.state_json)),
    updatedAt: String(row.updated_at),
  };
}

export function listAllMatches() {
  const rows = db.prepare('SELECT id FROM matches ORDER BY id ASC').all() as Array<{ id: string }>;
  return rows.map((r) => getMatchRow(r.id)).filter((m): m is NonNullable<typeof m> => m !== null);
}

export function saveMatchState(matchId: string, state: MatchStateInternal, lastSeq: number) {
  const now = new Date().toISOString();
  stmtUpsertMatch.run(matchId, state.title, state.status, lastSeq, state.cycle, JSON.stringify(state), now);
}

export function insertBallRow(ball: BallMessage) {
  stmtInsertBall.run(
    ball.matchId,
    ball.seq,
    ball.cycle,
    ball.innings,
    ball.over,
    ball.ball,
    ball.isLegal ? 1 : 0,
    ball.batter,
    ball.bowler,
    ball.runsBat,
    ball.extra,
    ball.extraRuns,
    ball.totalRuns,
    ball.wicket ? JSON.stringify(ball.wicket) : null,
    ball.label,
    JSON.stringify(ball.score),
    ball.commentary,
    ball.commentaryLang ? JSON.stringify(ball.commentaryLang) : null,
    ball.sentAt,
    ball.createdAt
  );
}

export function updateBallCommentary(
  matchId: string,
  seq: number,
  text: string,
  lang: { en: string; hi: string; hinglish: string }
) {
  stmtUpdateCommentary.run(text, JSON.stringify(lang), matchId, seq);
}

export function getBallsAfter(matchId: string, since: number, limit = 500): BallMessage[] {
  const t0 = performance.now();
  const safeLimit = Math.max(1, Math.min(2000, limit));
  const rows = stmtBallsAfter.all(matchId, since, safeLimit) as Array<Record<string, unknown>>;
  recordDbTiming(performance.now() - t0);
  return rows.map(rowToBall);
}

export function getBallBySeq(matchId: string, seq: number): BallMessage | null {
  const row = stmtGetBallBySeq.get(matchId, seq) as Record<string, unknown> | undefined;
  return row ? rowToBall(row) : null;
}

export function getLastSeq(matchId: string): number {
  const row = stmtLastSeq.get(matchId) as { last_seq: number } | undefined;
  return row ? Number(row.last_seq) : 0;
}

export function getHighlights(matchId: string, cycle: number, limit = 20): HighlightItem[] {
  const rows = db
    .prepare(
      `SELECT seq, cycle, innings, over_no, ball_no, batter, bowler, runs_bat, total_runs, wicket_json, label
       FROM balls
       WHERE match_id = ? AND cycle = ? AND (wicket_json IS NOT NULL OR runs_bat = 6)
       ORDER BY seq DESC
       LIMIT ?`
    )
    .all(matchId, cycle, limit) as Array<Record<string, unknown>>;

  return rows.map((r) => {
    const isWicket = Boolean(r.wicket_json);
    const wicket = isWicket ? JSON.parse(String(r.wicket_json)) : null;
    const overStr = `${r.over_no}.${r.ball_no}`;
    return {
      seq: Number(r.seq),
      cycle: Number(r.cycle),
      innings: Number(r.innings) as 1 | 2,
      over: Number(r.over_no),
      ball: Number(r.ball_no),
      kind: isWicket ? 'wicket' : 'six',
      title: isWicket ? `WICKET! ${wicket.playerOut} (${wicket.kind})` : `SIX! ${r.batter}`,
      detail: `${r.bowler} to ${r.batter} · Over ${overStr}`,
      label: String(r.label),
      runs: Number(r.total_runs),
    };
  });
}

// Users
export function getUserByEmail(email: string): DbUserRow | null {
  const row = db.prepare('SELECT * FROM users WHERE lower(email) = lower(?)').get(email) as DbUserRow | undefined;
  return row ?? null;
}

export function getUserById(id: string): AuthUser | null {
  const row = db.prepare('SELECT id, email, name, role, created_at FROM users WHERE id = ?').get(id) as
    | { id: string; email: string; name: string; role: Role; created_at: string }
    | undefined;
  if (!row) return null;
  return { id: row.id, email: row.email, name: row.name, role: row.role, createdAt: row.created_at };
}

export function hasAnyAdmin(): boolean {
  const row = db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'admin'").get() as { cnt: number };
  return row.cnt > 0;
}

export function getRegisteredUsersCount(): number {
  const row = db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number };
  return Number(row.cnt);
}

export function listRegisteredUsers(limit = 50, search = ''): AuthUser[] {
  const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
  const q = search.trim().toLowerCase();
  const rows = q
    ? (db
        .prepare(
          `SELECT id, email, name, role, created_at FROM users
           WHERE lower(email) LIKE ? OR lower(name) LIKE ?
           ORDER BY created_at DESC
           LIMIT ?`
        )
        .all(`%${q}%`, `%${q}%`, safeLimit) as Array<{
        id: string;
        email: string;
        name: string;
        role: Role;
        created_at: string;
      }>)
    : (db
        .prepare(
          `SELECT id, email, name, role, created_at FROM users
           ORDER BY created_at DESC
           LIMIT ?`
        )
        .all(safeLimit) as Array<{
        id: string;
        email: string;
        name: string;
        role: Role;
        created_at: string;
      }>);

  return rows.map((row) => ({
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    createdAt: row.created_at,
  }));
}

export function createUser(id: string, email: string, name: string, passwordHash: string, role: Role): AuthUser {
  const now = new Date().toISOString();
  db.prepare('INSERT INTO users (id, email, name, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
    id,
    email.trim().toLowerCase(),
    name.trim(),
    passwordHash,
    role,
    now
  );
  return { id, email: email.trim().toLowerCase(), name: name.trim(), role, createdAt: now };
}

export function upsertEnvAdmin(id: string, email: string, passwordHash: string) {
  const existing = getUserByEmail(email);
  if (existing) {
    db.prepare("UPDATE users SET password_hash = ?, role = 'admin' WHERE id = ?").run(passwordHash, existing.id);
    return existing.id;
  }
  const created = createUser(id, email, 'Match Admin', passwordHash, 'admin');
  return created.id;
}

// Predictions (atomic transaction enforcing lock & uniqueness)
export function submitPredictionTx(
  userId: string,
  matchId: string,
  innings: 1 | 2,
  overNo: number,
  bucket: Bucket
): { ok: true; record: PredictionRecord } | { ok: false; status: 404 | 409; error: string } {
  const fn = db.transaction(() => {
    const match = getMatchRow(matchId);
    if (!match) {
      return { ok: false as const, status: 404 as const, error: 'Match not found' };
    }
    const open = getOpenOver(match.state);
    if (innings !== open.innings || overNo !== open.over) {
      return {
        ok: false as const,
        status: 409 as const,
        error: `Over locked. Currently open for prediction: Innings ${open.innings}, Over ${open.over}.`,
      };
    }

    // If predicting innings 1 over 1 at the end of innings 2, it belongs to next cycle
    const targetCycle =
      match.state.innings === 2 && open.innings === 1 && open.over === 1 ? match.cycle + 1 : match.cycle;

    const info = db
      .prepare(
        `INSERT OR IGNORE INTO predictions (user_id, match_id, cycle, innings, over_no, bucket, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(userId, matchId, targetCycle, innings, overNo, bucket, new Date().toISOString());

    if (info.changes === 0) {
      return {
        ok: false as const,
        status: 409 as const,
        error: 'You have already submitted a prediction for this over.',
      };
    }

    const row = db
      .prepare(
        `SELECT * FROM predictions WHERE user_id = ? AND match_id = ? AND cycle = ? AND innings = ? AND over_no = ?`
      )
      .get(userId, matchId, targetCycle, innings, overNo) as Record<string, unknown>;

    return {
      ok: true as const,
      record: {
        userId: String(row.user_id),
        matchId: String(row.match_id),
        cycle: Number(row.cycle),
        innings: Number(row.innings) as 1 | 2,
        overNo: Number(row.over_no),
        bucket: String(row.bucket) as Bucket,
        actualRuns: row.actual_runs === null ? null : Number(row.actual_runs),
        points: row.points === null ? null : Number(row.points),
        createdAt: String(row.created_at),
      },
    };
  });

  return fn();
}

export function scoreOverPredictions(matchId: string, cycle: number, innings: 1 | 2, overNo: number, actualRuns: number): number {
  const rows = db
    .prepare(
      `SELECT user_id, bucket FROM predictions
       WHERE match_id = ? AND cycle = ? AND innings = ? AND over_no = ? AND points IS NULL`
    )
    .all(matchId, cycle, innings, overNo) as Array<{ user_id: string; bucket: Bucket }>;

  if (rows.length === 0) return 0;

  const update = db.prepare(
    `UPDATE predictions SET actual_runs = ?, points = ?
     WHERE user_id = ? AND match_id = ? AND cycle = ? AND innings = ? AND over_no = ?`
  );
  const tx = db.transaction(() => {
    for (const r of rows) {
      const pts = scorePredictionPoints(r.bucket, actualRuns);
      update.run(actualRuns, pts, r.user_id, matchId, cycle, innings, overNo);
    }
  });
  tx();
  return rows.length;
}

export function getUserPredictions(userId: string, matchId: string, limit = 20): PredictionRecord[] {
  const rows = db
    .prepare(
      `SELECT * FROM predictions
       WHERE user_id = ? AND match_id = ?
       ORDER BY cycle DESC, innings DESC, over_no DESC
       LIMIT ?`
    )
    .all(userId, matchId, limit) as Array<Record<string, unknown>>;

  return rows.map((row) => ({
    userId: String(row.user_id),
    matchId: String(row.match_id),
    cycle: Number(row.cycle),
    innings: Number(row.innings) as 1 | 2,
    overNo: Number(row.over_no),
    bucket: String(row.bucket) as Bucket,
    actualRuns: row.actual_runs === null ? null : Number(row.actual_runs),
    points: row.points === null ? null : Number(row.points),
    createdAt: String(row.created_at),
  }));
}

function computeStreakAndBadges(matchId: string, userId: string): { streak: number; badges: string[] } {
  const rows = db
    .prepare(
      `SELECT points FROM predictions
       WHERE match_id = ? AND user_id = ? AND points IS NOT NULL
       ORDER BY created_at DESC`
    )
    .all(matchId, userId) as Array<{ points: number }>;

  let streak = 0;
  for (const r of rows) {
    if (r.points > 0) streak += 1;
    else break;
  }
  const exacts = rows.filter((r) => r.points === 10).length;
  const badges: string[] = [];
  if (rows.length >= 1 && rows.some((r) => r.points > 0)) badges.push('First Hit');
  if (exacts >= 2) badges.push('Sharp Eye');
  if (streak >= 3) badges.push('3-in-a-Row');
  if (exacts >= 5) badges.push('Pitch Oracle');
  return { streak, badges };
}

export function getLeaderboard(matchId: string, limit = 25): LeaderboardEntry[] {
  const rows = db
    .prepare(
      `SELECT
         u.id as user_id,
         u.name as name,
         COALESCE(SUM(COALESCE(p.points, 0)), 0) as total_points,
         COUNT(p.over_no) as predictions_count,
         SUM(CASE WHEN p.points = 10 THEN 1 ELSE 0 END) as exact_hits,
         SUM(CASE WHEN p.points = 3 THEN 1 ELSE 0 END) as near_hits
       FROM predictions p
       JOIN users u ON u.id = p.user_id
       WHERE p.match_id = ?
       GROUP BY u.id
       ORDER BY total_points DESC, exact_hits DESC, predictions_count ASC, u.name ASC
       LIMIT ?`
    )
    .all(matchId, limit) as Array<{
    user_id: string;
    name: string;
    total_points: number;
    predictions_count: number;
    exact_hits: number;
    near_hits: number;
  }>;

  return rows.map((r, idx) => {
    const { streak, badges } = computeStreakAndBadges(matchId, r.user_id);
    return {
      rank: idx + 1,
      userId: r.user_id,
      name: r.name,
      points: Number(r.total_points),
      predictionsCount: Number(r.predictions_count),
      exactHits: Number(r.exact_hits),
      nearHits: Number(r.near_hits),
      currentStreak: streak,
      badges,
    };
  });
}

// Chat
export function saveChatMessage(matchId: string, userId: string, text: string): ChatMessageDTO {
  const now = new Date().toISOString();
  const info = db
    .prepare('INSERT INTO chat_messages (match_id, user_id, text, created_at) VALUES (?, ?, ?, ?)')
    .run(matchId, userId, text, now);
  const user = getUserById(userId)!;
  return {
    id: Number(info.lastInsertRowid),
    matchId,
    userId,
    userName: user.name,
    userRole: user.role,
    text,
    createdAt: now,
  };
}

export function getRecentChat(matchId: string, limit = 50): ChatMessageDTO[] {
  const rows = db
    .prepare(
      `SELECT c.id, c.match_id, c.user_id, c.text, c.created_at, u.name as user_name, u.role as user_role
       FROM chat_messages c
       JOIN users u ON u.id = c.user_id
       WHERE c.match_id = ?
       ORDER BY c.id DESC
       LIMIT ?`
    )
    .all(matchId, Math.max(1, Math.min(200, limit))) as Array<Record<string, unknown>>;

  return rows.reverse().map((r) => ({
    id: Number(r.id),
    matchId: String(r.match_id),
    userId: String(r.user_id),
    userName: String(r.user_name),
    userRole: String(r.user_role) as Role,
    text: String(r.text),
    createdAt: String(r.created_at),
  }));
}

// Innings summaries
export function saveInningsSummary(matchId: string, summary: InningsSummary) {
  db.prepare(
    `INSERT INTO innings_summaries (match_id, cycle, innings, summary_json, created_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(match_id, cycle, innings) DO UPDATE SET summary_json = excluded.summary_json`
  ).run(matchId, summary.cycle, summary.innings, JSON.stringify(summary), summary.createdAt);
}

export function getInningsSummaries(matchId: string, cycle?: number): InningsSummary[] {
  const rows = cycle
    ? (db
        .prepare(
          'SELECT summary_json FROM innings_summaries WHERE match_id = ? AND cycle = ? ORDER BY innings ASC'
        )
        .all(matchId, cycle) as Array<{ summary_json: string }>)
    : (db
        .prepare(
          'SELECT summary_json FROM innings_summaries WHERE match_id = ? ORDER BY cycle DESC, innings DESC LIMIT 6'
        )
        .all(matchId) as Array<{ summary_json: string }>);

  return rows.map((r) => JSON.parse(r.summary_json));
}

// AI cache
export function getAiCache<T>(key: string, maxAgeMs: number): T | null {
  const row = db.prepare('SELECT value_json, updated_at FROM ai_cache WHERE cache_key = ?').get(key) as
    | { value_json: string; updated_at: number }
    | undefined;
  if (!row) return null;
  if (Date.now() - row.updated_at > maxAgeMs) return null;
  return JSON.parse(row.value_json) as T;
}

export function setAiCache(key: string, value: unknown) {
  db.prepare(
    `INSERT INTO ai_cache (cache_key, value_json, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(cache_key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
  ).run(key, JSON.stringify(value), Date.now());
}

/**
 * Seed the always-live `demo` match on first startup with 18 realistic balls (3 completed overs)
 * so the scoreboard, feed, batsmen, bowlers, and charts are immediately rich on first load.
 */
export function ensureDemoMatchSeeded() {
  const existing = getMatchRow('demo');
  if (existing) return;

  let state = createInningsState('demo', 1, 1, 20261224);
  let seq = 0;

  const tx = db.transaction(() => {
    saveMatchState('demo', state, 0);
    const seedTime = Date.now() - 18 * 2500;
    for (let i = 0; i < 18; i++) {
      const { delivery, nextSeed } = generateRealisticDelivery(state);
      state.seedState = nextSeed;
      const result = applyDelivery(state, delivery);
      state = result.nextState;
      seq += 1;
      const ts = seedTime + i * 2500;
      const snapshot = buildScoreSnapshot(state);
      const fallbackPack = formatInstantFallbackPack(
        result.bowlerName,
        result.batterName,
        delivery.runsBat,
        delivery.extra,
        delivery.extraRuns,
        delivery.wicket
      );
      const ballMsg: BallMessage = {
        type: 'ball',
        seq,
        matchId: 'demo',
        cycle: state.cycle,
        innings: state.innings,
        over: result.ballOverNo,
        ball: result.ballInOver,
        isLegal: result.isLegal,
        batter: result.batterName,
        bowler: result.bowlerName,
        runsBat: delivery.runsBat,
        extra: delivery.extra,
        extraRuns: delivery.extraRuns,
        totalRuns: result.totalRuns,
        wicket: delivery.wicket,
        label: result.label,
        score: snapshot,
        commentary: fallbackPack.en,
        commentaryLang: fallbackPack,
        sentAt: ts,
        createdAt: new Date(ts).toISOString(),
      };
      insertBallRow(ballMsg);
    }
    saveMatchState('demo', state, seq);
  });
  tx();
}

function formatInstantFallbackPack(
  bowler: string,
  batter: string,
  runsBat: number,
  extra: BallMessage['extra'],
  extraRuns: number,
  wicket: BallMessage['wicket']
): { en: string; hi: string; hinglish: string } {
  if (wicket) {
    return {
      en: `WICKET! ${bowler} dismisses ${batter} (${wicket.kind}) to break the momentum.`,
      hi: `विकेट! ${bowler} ने ${batter} को आउट किया (${wicket.kind}) और मैच में बड़ा मोड़ ला दिया।`,
      hinglish: `WICKET! ${bowler} ne ${batter} ko ${wicket.kind} kar diya — stadium mein zabardast shor!`,
    };
  }
  if (extra === 'wide') {
    return {
      en: `${bowler} drifts down the leg side for a wide (${extraRuns} extra).`,
      hi: `वाइड गेंद! ${bowler} की गेंद लाइन से बाहर, ${extraRuns} अतिरिक्त रन।`,
      hinglish: `Wide ball ${bowler} se, ${extraRuns} extra run mila aur dobara ball dalni hogi.`,
    };
  }
  if (extra === 'noball') {
    return {
      en: `No-ball called against ${bowler}; ${batter} gets a free hit next.`,
      hi: `नो-बॉल! ${bowler} ने ओवरस्टेप किया, अगली गेंद ${batter} के लिए फ़्री हिट।`,
      hinglish: `No-ball! ${bowler} ne overstep kiya — agli ball ${batter} ko Free Hit!`,
    };
  }
  if (extra === 'bye' || extra === 'legbye') {
    return {
      en: `Quiet appeal turned down, they scamper ${extraRuns} ${extra}.`,
      hi: `शानदार दौड़! ${batter} ने ${extraRuns} ${extra === 'bye' ? 'बाई' : 'लेग-बाई'} रन लिया।`,
      hinglish: `Smart running! ${batter} ne ${extraRuns} ${extra} chura liya.`,
    };
  }
  if (runsBat === 6) {
    return {
      en: `MASSIVE! ${batter} launches ${bowler} clean over the ropes for six.`,
      hi: `छक्का! ${batter} ने ${bowler} की गेंद को सीधे स्टैंड्स में पहुँचा दिया!`,
      hinglish: `CHHAKKA! ${batter} ne ${bowler} ko seedha stands mein bhej diya — six runs!`,
    };
  }
  if (runsBat === 4) {
    return {
      en: `Crisp timing from ${batter}, racing away off ${bowler} for four.`,
      hi: `चौका! ${batter} ने ${bowler} के ख़िलाफ़ गैप में शानदार शॉट लगाया।`,
      hinglish: `CHAUKA! ${batter} ki kamaal timing ${bowler} ke khilaaf, boundary pakki.`,
    };
  }
  if (runsBat === 0) {
    return {
      en: `Tight line from ${bowler}, dot ball defended calmly by ${batter}.`,
      hi: `डॉट बॉल। ${bowler} ने सटीक लाइन पर गेंद डालकर ${batter} को खामोश रखा।`,
      hinglish: `Dot ball. ${bowler} ki tight line, ${batter} koi run nahi nikaal paaye.`,
    };
  }
  return {
    en: `${batter} works ${bowler} into the gap for ${runsBat} ${runsBat === 1 ? 'run' : 'runs'}.`,
    hi: `${batter} ने ${bowler} की गेंद को गैप में खेलकर ${runsBat} रन लिया।`,
    hinglish: `${batter} ne ${bowler} ki ball gap mein kheli aur ${runsBat} ${runsBat === 1 ? 'run' : 'runs'} liye.`,
  };
}
