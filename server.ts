import 'dotenv/config';
import crypto from 'crypto';
import express, { type Request, type Response } from 'express';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import { buildScoreSnapshot, getOpenOver } from './src/shared/scoring.js';
import { ALLOWED_REACTIONS, CRICKET_GLOSSARY, type MatchPublicDTO } from './src/shared/types.js';
import { askTheMatch, generateChatDigest, generateMatchRecap, generatePredictionCoach, getAiMetrics, moderateChatMessage } from './server/ai.js';
import {
  checkChatRateLimit,
  checkLoginRateLimit,
  hashPassword,
  requireRole,
  seedAdminFromEnv,
  signToken,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/auth.js';
import {
  createUser,
  ensureDemoMatchSeeded,
  getBallBySeq,
  getBallsAfter,
  getDbMetrics,
  getHighlights,
  getInningsSummaries,
  getLeaderboard,
  getMatchRow,
  getRecentChat,
  getRegisteredUsersCount,
  getUserByEmail,
  getUserPredictions,
  hasAnyAdmin,
  listAllMatches,
  listRegisteredUsers,
  saveChatMessage,
  submitPredictionTx,
} from './server/db.js';
import { attachWebSocketHub, broadcastEvent, getHubMetrics, getViewerCount, queueReaction } from './server/hub.js';
import { getSimIntervalMs, setSimIntervalMs, startSimulatorLoop, tickMatch, type ForcedSimAction } from './server/sim.js';

// Bootstrap database and optional env admin
ensureDemoMatchSeeded();
seedAdminFromEnv();

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '64kb' }));

// Security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

function toPublicMatchDTO(matchId: string): MatchPublicDTO | null {
  const row = getMatchRow(matchId);
  if (!row) return null;
  const s = row.state;
  const open = getOpenOver(s);
  return {
    id: row.id,
    title: s.title,
    venue: s.venue,
    status: s.status,
    cycle: s.cycle,
    lastSeq: row.lastSeq,
    innings: s.innings,
    over: Math.floor(s.legalBalls / 6) + 1,
    openOver: open,
    teamA: s.teamA,
    teamB: s.teamB,
    firstInningsScore: s.firstInningsScore,
    score: buildScoreSnapshot(s),
    batters: s.batters,
    bowlers: s.bowlers,
    overHistory: s.overHistory,
    summaries: getInningsSummaries(matchId, s.cycle),
    viewers: getViewerCount(matchId),
    updatedAt: row.updatedAt,
  };
}

// =============================================================================
// REQUIRED CONTRACT ENDPOINTS
// =============================================================================

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok' });
});

app.get('/api/metrics', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    uptimeSec: Math.floor(process.uptime()),
    ballIntervalMs: getSimIntervalMs(),
    realtime: getHubMetrics(),
    ai: getAiMetrics(),
    database: {
      ...getDbMetrics(),
      registeredUsers: getRegisteredUsersCount(),
    },
  });
});

app.get('/api/glossary', (_req: Request, res: Response) => {
  res.json({ glossary: CRICKET_GLOSSARY });
});

// ---- Auth ----
const SignupSchema = z.object({
  email: z.string().email().max(180),
  password: z.string().min(6).max(128),
  name: z.string().trim().max(60).optional(),
});

const LoginSchema = z.object({
  email: z.string().email().max(180),
  password: z.string().min(1).max(128),
});

function deriveDisplayName(email: string, provided?: string): string {
  const cleaned = provided?.trim();
  if (cleaned) return cleaned;
  const local = email.split('@')[0] || 'Fan';
  const pretty = local
    .replace(/[._-]+/g, ' ')
    .replace(/[^a-zA-Z0-9 ]/g, '')
    .trim()
    .slice(0, 40);
  if (!pretty) return 'Cricket Fan';
  return pretty.replace(/\b\w/g, (ch) => ch.toUpperCase());
}

app.post('/api/auth/signup', async (req: Request, res: Response) => {
  const parsed = SignupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid email and password (6+ characters) are required.' });
    return;
  }
  const email = parsed.data.email.trim().toLowerCase();
  if (getUserByEmail(email)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }
  const displayName = deriveDisplayName(email, parsed.data.name);
  const passwordHash = await hashPassword(parsed.data.password);
  // Security invariant: signup ALWAYS creates a 'fan', ignoring any client-sent role
  const user = createUser(crypto.randomUUID(), email, displayName, passwordHash, 'fan');
  const token = await signToken(user);
  res.status(201).json({ token, user });
});

app.post('/api/auth/login', async (req: Request, res: Response) => {
  const parsed = LoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }
  const email = parsed.data.email.trim().toLowerCase();
  const limitKey = `${req.ip}:${email}`;
  if (!checkLoginRateLimit(limitKey)) {
    res.status(429).json({ error: 'Too many login attempts. Please wait a minute and try again.' });
    return;
  }
  const userRow = getUserByEmail(email);
  const valid = userRow ? await verifyPassword(parsed.data.password, userRow.password_hash) : false;
  // Identical error message for wrong email or wrong password to prevent enumeration
  if (!userRow || !valid) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  const user = { id: userRow.id, email: userRow.email, name: userRow.name, role: userRow.role };
  const token = await signToken(user);
  res.json({ token, user });
});

app.get('/api/auth/me', requireRole('fan', 'admin'), (req: AuthenticatedRequest, res: Response) => {
  res.json({ user: req.user });
});

// Admin-only user directory (never returns password hashes)
app.get('/api/admin/users', requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
  const search = typeof req.query.search === 'string' ? req.query.search.slice(0, 80) : '';
  const limitRaw = Number(req.query.limit || 50);
  const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(200, Math.floor(limitRaw))) : 50;
  res.json({
    total: getRegisteredUsersCount(),
    users: listRegisteredUsers(limit, search),
  });
});

// Safe one-time admin bootstrap (only available when ADMIN_PASSWORD env var is unset AND no admin exists yet)
app.get('/api/auth/admin-status', (_req: Request, res: Response) => {
  const envConfigured = Boolean(process.env.ADMIN_EMAIL?.trim() && process.env.ADMIN_PASSWORD?.trim());
  res.json({ envConfigured, hasAdmin: hasAnyAdmin() });
});

app.post('/api/auth/claim-admin', async (req: Request, res: Response) => {
  const envConfigured = Boolean(process.env.ADMIN_EMAIL?.trim() && process.env.ADMIN_PASSWORD?.trim());
  if (envConfigured || hasAnyAdmin()) {
    res.status(403).json({ error: 'Admin account is already configured.' });
    return;
  }
  const parsed = SignupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid email and password (6+ characters) are required.' });
    return;
  }
  const email = parsed.data.email.trim().toLowerCase();
  if (getUserByEmail(email)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }
  const displayName = deriveDisplayName(email, parsed.data.name);
  const passwordHash = await hashPassword(parsed.data.password);
  const admin = createUser(crypto.randomUUID(), email, displayName, passwordHash, 'admin');
  const token = await signToken(admin);
  res.status(201).json({ token, user: admin });
});

// ---- Matches & Balls ----
app.get('/api/matches', (_req: Request, res: Response) => {
  const matches = listAllMatches()
    .map((m) => toPublicMatchDTO(m.id))
    .filter((m): m is MatchPublicDTO => m !== null);
  res.json({ matches });
});

app.get('/api/matches/:id', (req: Request, res: Response) => {
  const dto = toPublicMatchDTO(String(req.params.id));
  if (!dto) {
    res.status(404).json({ error: 'Match not found' });
    return;
  }
  res.json({ match: dto });
});

app.get('/api/matches/:id/balls', (req: Request, res: Response) => {
  const matchId = String(req.params.id);
  if (!getMatchRow(matchId)) {
    res.status(404).json({ error: 'Match not found' });
    return;
  }
  const sinceRaw = req.query.since;
  const since = sinceRaw !== undefined && !Number.isNaN(Number(sinceRaw)) ? Math.max(0, Math.floor(Number(sinceRaw))) : 0;
  const limitRaw = req.query.limit;
  const limit = limitRaw !== undefined && !Number.isNaN(Number(limitRaw)) ? Math.min(1000, Math.max(1, Number(limitRaw))) : 500;
  const balls = getBallsAfter(matchId, since, limit);
  res.json({ balls });
});

// Time-travel scorecard endpoint: exact snapshot stored after any earlier ball seq
app.get('/api/matches/:id/scorecard', (req: Request, res: Response) => {
  const matchId = String(req.params.id);
  const seq = Number(req.query.seq);
  if (Number.isNaN(seq) || seq < 1) {
    res.status(400).json({ error: 'Valid seq query parameter required.' });
    return;
  }
  const ball = getBallBySeq(matchId, Math.floor(seq));
  if (!ball) {
    res.status(404).json({ error: 'Ball sequence not found.' });
    return;
  }
  res.json({ ball, score: ball.score });
});

app.get('/api/matches/:id/highlights', (req: Request, res: Response) => {
  const matchId = String(req.params.id);
  const row = getMatchRow(matchId);
  if (!row) {
    res.status(404).json({ error: 'Match not found' });
    return;
  }
  res.json({ highlights: getHighlights(matchId, row.cycle, 25) });
});

app.get('/api/matches/:id/summary', (req: Request, res: Response) => {
  const matchId = String(req.params.id);
  if (!getMatchRow(matchId)) {
    res.status(404).json({ error: 'Match not found' });
    return;
  }
  res.json({ summaries: getInningsSummaries(matchId) });
});

app.get('/api/matches/:id/recap', async (req: Request, res: Response) => {
  const matchId = String(req.params.id);
  const result = await generateMatchRecap(matchId);
  res.json(result);
});

// ---- Predictions & Leaderboard ----
const PredictionSchema = z.object({
  innings: z.union([z.literal(1), z.literal(2)]),
  over: z.number().int().min(1).max(20),
  bucket: z.enum(['0-5', '6-10', '11+']),
});

app.post('/api/matches/:id/predictions', requireRole('fan', 'admin'), (req: AuthenticatedRequest, res: Response) => {
  const parsed = PredictionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide { innings: 1|2, over: 1-20, bucket: "0-5"|"6-10"|"11+" }.' });
    return;
  }
  const matchId = String(req.params.id);
  const result = submitPredictionTx(
    req.user!.id,
    matchId,
    parsed.data.innings,
    parsed.data.over,
    parsed.data.bucket
  );
  if (!result.ok) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  broadcastEvent(matchId, { type: 'leaderboard', matchId, leaderboard: getLeaderboard(matchId) });
  res.status(201).json({ prediction: result.record });
});

app.get('/api/matches/:id/predictions/me', requireRole('fan', 'admin'), (req: AuthenticatedRequest, res: Response) => {
  const matchId = String(req.params.id);
  const predictions = getUserPredictions(req.user!.id, matchId, 25);
  const board = getLeaderboard(matchId, 100);
  const me = board.find((e) => e.userId === req.user!.id) || null;
  res.json({ predictions, stats: me });
});

app.get('/api/matches/:id/coach', requireRole('fan', 'admin'), async (req: AuthenticatedRequest, res: Response) => {
  const matchId = String(req.params.id);
  const predictions = getUserPredictions(req.user!.id, matchId, 30);
  const result = await generatePredictionCoach(matchId, predictions);
  res.json(result);
});

app.get('/api/matches/:id/leaderboard', (req: Request, res: Response) => {
  const matchId = String(req.params.id);
  if (!getMatchRow(matchId)) {
    res.status(404).json({ error: 'Match not found' });
    return;
  }
  res.json({ leaderboard: getLeaderboard(matchId, 30) });
});

// ---- Fan Chat (Rate Limit 5/10s -> 429, Two-Layer AI Moderation -> 422) ----
const ChatSchema = z.object({
  text: z.string().trim().min(1).max(280),
});

app.get('/api/matches/:id/chat', (req: Request, res: Response) => {
  const matchId = String(req.params.id);
  if (!getMatchRow(matchId)) {
    res.status(404).json({ error: 'Match not found' });
    return;
  }
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 50)));
  res.json({ messages: getRecentChat(matchId, limit) });
});

app.get('/api/matches/:id/chat/digest', async (req: Request, res: Response) => {
  const matchId = String(req.params.id);
  res.json(await generateChatDigest(matchId));
});

app.post('/api/matches/:id/chat', requireRole('fan', 'admin'), async (req: AuthenticatedRequest, res: Response) => {
  const matchId = String(req.params.id);
  if (!getMatchRow(matchId)) {
    res.status(404).json({ error: 'Match not found' });
    return;
  }

  // 1. Sliding-window rate limit (5 messages per 10s per user)
  const rl = checkChatRateLimit(req.user!.id);
  if (!rl.allowed) {
    res.setHeader('Retry-After', String(rl.retryAfterSec));
    res.status(429).json({
      error: `Slow down! Max 5 messages every 10 seconds. Try again in ${rl.retryAfterSec}s.`,
    });
    return;
  }

  // 2. Validate text length
  const parsed = ChatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Message must be between 1 and 280 characters.' });
    return;
  }

  // 3. Two-layer AI moderation (never saves or broadcasts blocked messages)
  const mod = await moderateChatMessage(parsed.data.text);
  if (!mod.allowed) {
    res.status(422).json({ error: mod.reason || 'Message blocked for violating community guidelines.' });
    return;
  }

  // 4. Persist & broadcast
  const message = saveChatMessage(matchId, req.user!.id, parsed.data.text);
  broadcastEvent(matchId, { type: 'chat', matchId, message });
  res.status(201).json({ message });
});

// ---- Batched Fan Reactions ----
const ReactionSchema = z.object({
  emoji: z.enum(ALLOWED_REACTIONS),
});

app.post('/api/matches/:id/reactions', (req: Request, res: Response) => {
  const matchId = String(req.params.id);
  const parsed = ReactionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Unsupported reaction emoji.' });
    return;
  }
  queueReaction(matchId, parsed.data.emoji);
  res.json({ ok: true });
});

// ---- Grounded "Ask the match" ----
const AskSchema = z.object({
  question: z.string().trim().min(2).max(240),
});

app.post('/api/matches/:id/ask', async (req: Request, res: Response) => {
  const matchId = String(req.params.id);
  const parsed = AskSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please ask a question (2–240 characters).' });
    return;
  }
  const answer = await askTheMatch(matchId, parsed.data.question);
  res.json(answer);
});

// ---- Admin-only Simulate Endpoint ----
const SimulateSchema = z
  .object({
    action: z
      .enum(['ball', 'six', 'four', 'wicket', 'wide', 'noball', 'end_innings', 'pause', 'resume', 'reset_cycle', 'set_pace'])
      .optional(),
    paceMs: z.number().int().min(1500).max(15000).optional(),
  })
  .optional();

app.post('/api/matches/:id/simulate', requireRole('admin'), async (req: AuthenticatedRequest, res: Response) => {
  const matchId = String(req.params.id);
  if (!getMatchRow(matchId)) {
    res.status(404).json({ error: 'Match not found' });
    return;
  }
  const parsed = SimulateSchema.safeParse(req.body);
  if (parsed.success && parsed.data?.action === 'set_pace' && parsed.data.paceMs) {
    const updatedMs = setSimIntervalMs(parsed.data.paceMs);
    res.json({ ok: true, status: 'pace_updated', ballIntervalMs: updatedMs });
    return;
  }
  const action: ForcedSimAction =
    parsed.success && parsed.data?.action && parsed.data.action !== 'set_pace' ? parsed.data.action : 'ball';
  try {
    const result = await tickMatch(matchId, action, true);
    res.json({ ok: true, ballIntervalMs: getSimIntervalMs(), ...result });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Simulation failed' });
  }
});

// =============================================================================
// HTTP + WEBSOCKET + VITE/STATIC SETUP
// =============================================================================

async function bootstrap() {
  const server = http.createServer(app);
  attachWebSocketHub(server);

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT || 3000);
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Krikbuzz Live listening on http://localhost:${PORT} (WS at /ws)`);
    startSimulatorLoop();
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
