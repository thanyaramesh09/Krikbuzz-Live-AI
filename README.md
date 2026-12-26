# Krikbuzz Live

A real-time, mobile-first cricket match centre with a persistent SQLite database, an always-live looping T20 simulator (`matchId: demo`), gapless WebSocket replay, over predictions with atomic locking, rate-limited & AI-moderated fan chat, multi-language AI ball commentary, and strictly grounded "Ask the match" Q&A.

## Architecture

```
React + Vite + Tailwind v4 (PWA)
   ├── REST API (/api/*) ─────────► Express Server ─────► SQLite (WAL mode)
   └── WebSocket (/ws)  ◄─────────► WebSocket Hub  ◄───┘
                                         ▲
   Ball Simulator (every 2.5s) ──────────┤ (broadcast immediately after commit)
        └── Async AI Queue (Gemini) ─────┴─► Commentary / Innings Summary
```

### Design rules
1. **Database is the source of truth.** WebSockets are fast delivery; every ball carries a strictly increasing `seq` even across looping match cycles.
2. **Never block the live feed on AI.** Balls commit and broadcast immediately with an instant fallback line; Gemini commentary (`gemini-helium`) arrives asynchronously as a second `type: "commentary"` event.
3. **Zero invented stats.** For "Ask the match", Gemini only classifies the question into an allowed intent enum. Code queries the exact numbers from stored state and formats the answer alongside `"How I know this"` proof sources.

## Required Contract Endpoints

- `GET /api/health` → `{ "status": "ok" }`
- `POST /api/auth/signup` `{ email, password, name }` → `{ token, user }` (always creates `fan`, HTTP `409` on duplicate email)
- `POST /api/auth/login` `{ email, password }` → `{ token, user }` (identical HTTP `401` message for wrong email or password)
- `GET /api/matches` / `GET /api/matches/:id`
- `GET /api/matches/:id/balls?since=<seq>` → `{ balls: [...] }`
- `WebSocket /ws?matchId=<id>&since=<seq>` (gapless replay with `type: "ball"` and monotonic `seq`)
- `POST /api/matches/:id/predictions` `{ innings, over, bucket }` (`0-5`, `6-10`, `11+`, HTTP `409` if locked or duplicate)
- `GET /api/matches/:id/leaderboard`
- `POST /api/matches/:id/chat` `{ text }` (HTTP `429` over 5 msgs/10s; HTTP `422` if moderation blocks abuse)
- `POST /api/matches/:id/ask` `{ question }` → `{ answer, intent, grounded, sources }`
- `POST /api/matches/:id/simulate` (Admin only — `401` without token, `403` for `fan`)

## Assumptions (where the statement leaves room)
- **Overs numbering:** 1-based (`1` to `20`). While over 3 is in progress (`2.x`), over `4` is open for prediction.
- **"3 for the next one":** interpreted as either adjacent bucket (`0-5` ↔ `6-10` ↔ `11+`). Over runs include extras.
- **Demo looping:** `cycle` increments each time a 2-innings T20 finishes, while `seq` keeps rising monotonically so predictions for Innings 1 Over 1 don't collide across cycles.

## Environment Variables
See `.env.example`:
- `GEMINI_API_KEY`: server-side Gemini API key (automatically injected in AI Studio).
- `ADMIN_EMAIL` / `ADMIN_PASSWORD`: optional env seed for the admin account. When unset, the first admin can be claimed once from the Sign In modal.
- `JWT_SECRET`: optional signing secret (falls back to a CSPRNG key in memory).
- `LLM_DAILY_BUDGET`: daily cap on Gemini calls (default `400`).
- `BALL_INTERVAL_MS`: simulator cadence (default `2500` ms).

## Tests
- **Scoring unit tests:** `npm run test:unit`
- **50-client fan-out test:** `node load/fanout.js ws://localhost:3000 12000`

## Walkthrough Notes
- **How a reconnecting fan gets missed balls:** The client tracks `lastSeq` and connects to `/ws?matchId=demo&since=<lastSeq>`. The server joins the socket into the match room **first** with `live = false`, buffers any new live balls in `held`, streams stored DB rows strictly after `lastSeq` in pages of 500, flushes `held` sorted by `seq` with no `await` gap, then flips `live = true`. Duplicates are skipped by `seq`.
- **How we stop AI from inventing stats:** Rules match common questions first. Gemini only selects an intent from a fixed enum (or phrases supplied facts). Every number is computed in code from stored match state; commentary outputs are checked so no unlisted numbers leak through; predictions/career/injection prompts return a polite refusal.
- **What breaks first at 100,000 fans:** Single-process WebSocket fan-out CPU/memory (each ball = 100k sends) and reconnect storms hitting the database. Scale-out path: multiple stateless WS hub instances behind a load balancer connected via Redis pub/sub, recent-ball ring buffer in Redis/memory, jittered exponential backoff on reconnects, and batched chat/reactions.
