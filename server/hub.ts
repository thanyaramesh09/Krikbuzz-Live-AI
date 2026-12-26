import type { IncomingMessage } from 'http';
import type { Server } from 'http';
import { WebSocket, WebSocketServer } from 'ws';
import type { BallMessage, ServerWsEvent } from '../src/shared/types.js';
import { getBallsAfter, getLastSeq } from './db.js';

interface ClientConn {
  ws: WebSocket;
  matchId: string;
  lastSent: number;
  live: boolean;
  held: BallMessage[];
  compact: boolean;
  isAlive: boolean;
}

const rooms = new Map<string, Set<ClientConn>>();
const pendingReactions = new Map<string, Record<string, number>>();
const fanoutDelays: number[] = [];
let totalBallsBroadcast = 0;

function getRoom(matchId: string): Set<ClientConn> {
  let set = rooms.get(matchId);
  if (!set) {
    set = new Set();
    rooms.set(matchId, set);
  }
  return set;
}

export function getViewerCount(matchId: string): number {
  return rooms.get(matchId)?.size ?? 0;
}

export function getTotalConnectedClients(): number {
  let sum = 0;
  for (const s of rooms.values()) sum += s.size;
  return sum;
}

export function getHubMetrics() {
  const sorted = [...fanoutDelays].sort((a, b) => a - b);
  const avg = sorted.length ? sorted.reduce((a, b) => a + b, 0) / sorted.length : 0;
  const p99 = sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.99))] : 0;
  const max = sorted.length ? sorted[sorted.length - 1] : 0;
  return {
    connectedFans: getTotalConnectedClients(),
    ballsBroadcast: totalBallsBroadcast,
    avgFanoutMs: Number(avg.toFixed(2)),
    p99FanoutMs: Number(p99.toFixed(2)),
    maxFanoutMs: Number(max.toFixed(2)),
    samples: sorted.length,
  };
}

function recordDelay(ms: number) {
  fanoutDelays.push(Math.max(0, ms));
  if (fanoutDelays.length > 500) fanoutDelays.shift();
}

function sendBall(c: ClientConn, b: BallMessage, preSerialized?: string) {
  if (b.seq <= c.lastSent) return; // idempotent dedupe
  if (c.ws.readyState !== WebSocket.OPEN) return;
  if (c.ws.bufferedAmount > 1_000_000) {
    c.ws.terminate();
    return;
  }

  let payload = preSerialized;
  if (c.compact) {
    payload = JSON.stringify({
      type: 'ball',
      seq: b.seq,
      matchId: b.matchId,
      cycle: b.cycle,
      innings: b.innings,
      over: b.over,
      ball: b.ball,
      label: b.label,
      batter: b.batter,
      bowler: b.bowler,
      runsBat: b.runsBat,
      extra: b.extra,
      extraRuns: b.extraRuns,
      totalRuns: b.totalRuns,
      wicket: b.wicket,
      score: {
        runs: b.score.runs,
        wickets: b.score.wickets,
        overs: b.score.overs,
        runRate: b.score.runRate,
        target: b.score.target,
        battingTeam: b.score.battingTeam,
        bowlingTeam: b.score.bowlingTeam,
        statusText: b.score.statusText,
        recentBalls: b.score.recentBalls,
      },
      sentAt: b.sentAt,
    });
  } else if (!payload) {
    payload = JSON.stringify(b);
  }

  c.ws.send(payload);
  c.lastSent = b.seq;
  recordDelay(Date.now() - b.sentAt);
}

/**
 * Gapless replay algorithm:
 * 1. Client is already inside the room with live = false.
 * 2. Live balls arriving during catch-up are pushed to c.held.
 * 3. Read DB pages of 500 strictly after c.lastSent.
 * 4. Flush c.held sorted by seq with NO await in between, then flip c.live = true.
 */
async function catchUp(matchId: string, c: ClientConn) {
  c.live = false;
  try {
    let page: BallMessage[];
    do {
      if (c.ws.readyState !== WebSocket.OPEN) return;
      page = getBallsAfter(matchId, c.lastSent, 500);
      for (const b of page) {
        sendBall(c, b);
      }
    } while (page.length === 500);

    // No await below: nothing can slip between DB replay and live stream
    if (c.held.length > 0) {
      c.held.sort((a, b) => a.seq - b.seq);
      for (const b of c.held) {
        sendBall(c, b);
      }
      c.held = [];
    }
    c.live = true;
  } catch {
    try {
      c.ws.close(1011, 'Replay failed');
    } catch {
      // ignore
    }
  }
}

export function broadcastBall(matchId: string, ball: BallMessage) {
  const room = rooms.get(matchId);
  if (!room || room.size === 0) return;

  const serialized = JSON.stringify(ball);
  totalBallsBroadcast += 1;

  for (const c of room) {
    if (!c.live) {
      c.held.push(ball);
    } else if (ball.seq > c.lastSent + 1) {
      // Gap detected — repair from DB
      c.held.push(ball);
      void catchUp(matchId, c);
    } else {
      sendBall(c, ball, serialized);
    }
  }
}

export function broadcastEvent(matchId: string, event: ServerWsEvent) {
  const room = rooms.get(matchId);
  if (!room || room.size === 0) return;
  const msg = JSON.stringify(event);
  for (const c of room) {
    if (c.ws.readyState === WebSocket.OPEN && c.ws.bufferedAmount <= 1_000_000) {
      c.ws.send(msg);
    }
  }
}

function broadcastViewers(matchId: string) {
  broadcastEvent(matchId, { type: 'viewers', matchId, count: getViewerCount(matchId) });
}

export function queueReaction(matchId: string, emoji: string) {
  let map = pendingReactions.get(matchId);
  if (!map) {
    map = {};
    pendingReactions.set(matchId, map);
  }
  map[emoji] = (map[emoji] || 0) + 1;
}

export function attachWebSocketHub(server: Server) {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req: IncomingMessage, socket, head) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      if (url.pathname !== '/ws') {
        // Leave Vite or unrelated upgrades untouched
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req, url);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws: WebSocket, _req: IncomingMessage, url: URL) => {
    const matchId = url.searchParams.get('matchId') || 'demo';
    const sinceParam = url.searchParams.get('since');
    const compact = url.searchParams.get('compact') === '1';

    let lastSent: number;
    if (sinceParam !== null && sinceParam !== '' && !Number.isNaN(Number(sinceParam))) {
      lastSent = Math.max(0, Math.floor(Number(sinceParam)));
    } else {
      // Fresh client with no since: start from live tip so it doesn't download old history
      lastSent = getLastSeq(matchId);
    }

    const client: ClientConn = {
      ws,
      matchId,
      lastSent,
      live: false,
      held: [],
      compact,
      isAlive: true,
    };

    // Join room FIRST before reading DB
    const room = getRoom(matchId);
    room.add(client);
    broadcastViewers(matchId);

    ws.on('pong', () => {
      client.isAlive = true;
    });

    ws.on('message', (data) => {
      // Optional lightweight client ping/pong or reaction
      try {
        const parsed = JSON.parse(String(data));
        if (parsed?.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
        }
      } catch {
        // Ignore malformed client frames
      }
    });

    ws.on('close', () => {
      room.delete(client);
      if (room.size === 0) rooms.delete(matchId);
      else broadcastViewers(matchId);
    });

    ws.on('error', () => {
      room.delete(client);
    });

    void catchUp(matchId, client);
  });

  // 30s heartbeat to drop dead sockets
  const heartbeat = setInterval(() => {
    for (const room of rooms.values()) {
      for (const c of room) {
        if (!c.isAlive) {
          room.delete(c);
          c.ws.terminate();
          continue;
        }
        c.isAlive = false;
        if (c.ws.readyState === WebSocket.OPEN) {
          c.ws.ping();
        }
      }
    }
  }, 30_000);
  heartbeat.unref?.();

  // Flush aggregated fan reactions every 1s (protects fan-out at scale)
  const reactionFlusher = setInterval(() => {
    for (const [matchId, counts] of pendingReactions.entries()) {
      if (Object.keys(counts).length > 0) {
        broadcastEvent(matchId, { type: 'reaction_burst', matchId, counts });
        pendingReactions.delete(matchId);
      }
    }
  }, 1000);
  reactionFlusher.unref?.();

  return wss;
}
