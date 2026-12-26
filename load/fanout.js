/**
 * 50-client WebSocket fan-out & zero-gap replay verification script.
 * Usage: node load/fanout.js ws://localhost:3000 15000
 */
import WebSocket from 'ws';

const base = process.argv[2] || 'ws://localhost:3000';
const durationMs = Number(process.argv[3] || 12000);
const CLIENTS = 50;

const lags = [];
let gaps = 0;
let duplicates = 0;
let received = 0;
let connected = 0;
const sockets = [];

for (let i = 0; i < CLIENTS; i++) {
  let lastSeq;
  const ws = new WebSocket(`${base}/ws?matchId=demo`);
  ws.on('open', () => {
    connected += 1;
  });
  ws.on('message', (raw) => {
    const e = JSON.parse(String(raw));
    if (e.type !== 'ball') return;
    received += 1;
    if (lastSeq !== undefined) {
      if (e.seq === lastSeq) duplicates += 1;
      else if (e.seq !== lastSeq + 1) gaps += 1;
    }
    lastSeq = e.seq;
    if (typeof e.sentAt === 'number') {
      lags.push(Math.max(0, Date.now() - e.sentAt));
    }
  });
  sockets.push(ws);
}

setTimeout(() => {
  for (const ws of sockets) ws.close();
  lags.sort((a, b) => a - b);
  const p50 = lags.length ? lags[Math.floor(lags.length * 0.5)] : 0;
  const p99 = lags.length ? lags[Math.floor(lags.length * 0.99)] : 0;
  const max = lags.length ? lags[lags.length - 1] : 0;
  console.log(JSON.stringify({ clients: CLIENTS, connected, received, gaps, duplicates, p50Ms: p50, p99Ms: p99, maxMs: max }, null, 2));
  process.exit(gaps > 0 ? 1 : 0);
}, durationMs);
