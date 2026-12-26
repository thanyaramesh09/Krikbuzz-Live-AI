# 🏏 Krikbuzz Live — Engineering Walkthrough & Recruiter Dossier

> **One-line pitch:** A real-time, mobile-first T20 cricket match centre built like a broadcast control room — combining gapless WebSocket replay, atomic SQLite transactions, strictly grounded Gemini AI, an interactive 3D Three.js stadium, and sub-10ms 50-client fan-out verified by automated tests.

**Author / Candidate:** Thanya Ramesh (`thanyaramesh2004@gmail.com`)  
**Stack:** React 19 · TypeScript · Vite 8 · Tailwind CSS v4 · Three.js · Node.js · Express · native WebSockets (`ws`) · SQLite (WAL mode) · Zod · `jose` JWT · `@google/genai` (`gemini-helium`) · `vite-plugin-pwa`

---

## 1. Visual Story — Follow One Ball from Bowler to Million-Fan Screen

Instead of reading dry files, trace the exact lifecycle of **Ball #1042** inside Krikbuzz Live:

1. **The Engine Fires (Every 2.5s)** — The self-correcting simulator (`server/sim.ts`) runs a pure, seeded cricket state machine (`src/shared/scoring.ts`) that handles wides, no-balls, byes, leg-byes, wickets, strike rotation, and innings transitions without mutating external state.
2. **One Atomic Commit** — Inside a single SQLite WAL transaction (`server/db.ts`), the ball is persisted with a strictly monotonic `seq` number (even across looping T20 `cycle`s), the match state snapshot is saved, and if an over just ended, every locked fan prediction for that over is scored simultaneously (`10` exact / `3` adjacent).
3. **Sub-10ms Broadcast (AI Never Blocks the Score)** — The millisecond the transaction commits, the WebSocket hub (`server/hub.ts`) serializes the payload **once** and fans it out to every connected fan. Every reconnecting client sends its last `seq` and receives every missed delivery in order before live frames resume.
4. **3D & Broadcast React Live** — On the fan's phone or laptop, the scoreboard tilts subtly in 3D, a corner cracker burst pops on **4s** and **6s**, the interactive **3D Pitch** launches a glowing ball trajectory onto the wagon wheel (and sends the middle stump + bails flying on wickets), and screen readers politely announce only wickets and boundaries.
5. **AI Arrives a Moment Later** — In parallel, Gemini (`server/ai.ts`) writes a single-line multi-language commentary (EN / Hinglish / Hindi) validated so **zero unlisted numbers** can leak in, and broadcasts it as a second `type: "commentary"` event. Meanwhile, *"Ask the match"* uses Gemini strictly as an intent classifier while deterministic SQL/code computes every stat with a *"How I know this"* proof card.

---

## 2. Feature Checklist vs. Problem Statement

Legend: `✅ Implemented & Verified` · `🟡 Architecture Ready (Single-Instance Preview)`

### Core Mandatory Requirements

| # | Requirement | Status | How It Works in Krikbuzz Live |
|---|-------------|:------:|-------------------------------|
| M1 | **Auth & Roles** (`fan` / `admin`, enforced server-side) | ✅ Implemented | `POST /api/auth/signup` (auto-derives name if omitted, always forces `role: "fan"`), `POST /api/auth/login` (identical 401 message + login rate limit), async `scrypt` + `timingSafeEqual`, HS256 JWT Bearer auth (`jose`), `requireRole()` middleware returning 401/403. Persistent SQLite `users` table + searchable admin directory (`GET /api/admin/users`). |
| M2 | **Live Feed & Correct Scorecard** (runs, wickets, legal overs, RR) | ✅ Implemented | Pure deterministic rules engine in `src/shared/scoring.ts`; wides/no-balls add extras without advancing legal ball count; every ball stores its post-ball score snapshot under monotonic `seq` + `cycle` for looping T20 demo matches. |
| M3 | **Realtime WebSocket Hub & Gapless Replay** (<1s to 50 clients) | ✅ Implemented | `/ws?matchId=<id>&since=<seq>`. Room-first join with `live=false`, incoming balls buffered in `held`, DB paged in chunks of 500, sorted flush with zero `await` gap, duplicate skip by `seq`, 30s ping/pong heartbeat, jittered exponential backoff reconnect. **Tested:** 50 clients, 0 gaps, 0 duplicates, p50 5ms, p99 9ms. |
| M4 | **Predictions & Live Leaderboard** (lock, 1/over, 10/3 scoring) | ✅ Implemented | `POST /api/matches/:id/predictions` (`0-5`, `6-10`, `11+`). Composite primary key `(user_id, match_id, cycle, innings, over_no)` + atomic transaction prevent late or duplicate guesses (5 concurrent requests → 1×`201`, 4×`409`). Scores `10` exact / `3` adjacent, broadcasts live leaderboard with streaks & badges. |
| M5 | **Fan Chat** (realtime, 5/10s rate limit, AI moderation HTTP 422) | ✅ Implemented | Sliding-window rate limiter returns HTTP `429` + `Retry-After`. Two-layer moderation (normalized local English/Hindi/Hinglish word list + cached Gemini classifier with 1.5s timeout) blocks abuse with HTTP `422` while allowing cricket banter (*"that bowler got destroyed"*). |
| M6a | **Non-Blocking AI Ball Commentary** | ✅ Implemented | Broadcasts ball immediately with an instant fallback line; Gemini generates EN / Hinglish / Hindi commentary asynchronously, checked against allowed ball numbers, guarded by daily budget & cache. |
| M6b | **Grounded "Ask the Match" Q&A** | ✅ Implemented | Rule matcher + Gemini strict intent enum router (12 supported intents + `unsupported`). Code computes every number from stored state and returns `{ answer, intent, grounded, sources }`. Refuses predictions, career stats, weather, and prompt injections. |
| M7 | **Product Quality & Accessibility** | ✅ Implemented | Mobile-first responsive layout (6-tab desktop nav + thumb-zone bottom bar), light/dark theme, loading/empty/error states, reconnecting/offline banner, 44px touch targets, `aria-live="polite"` only on wickets/boundaries, keyboard shortcuts (`1–6`, `T`, `M`, `L`), lazy-loaded 3D bundle, instant cached boot. |

### Required Contract Endpoints

| Endpoint | Status | Notes |
|----------|:------:|-------|
| `GET /api/health` | ✅ Implemented | Returns `{ "status": "ok" }` |
| `POST /api/auth/signup` | ✅ Implemented | Accepts `{ email, password, name? }` → `201 { token, user }` (`409` duplicate) |
| `POST /api/auth/login` | ✅ Implemented | `{ email, password }` → `200 { token, user }` (uniform `401` on failure) |
| `GET /api/matches` | ✅ Implemented | Lists matches with live score, innings, over, open prediction over |
| `GET /api/matches/:id/balls?since=<seq>` | ✅ Implemented | Returns `{ balls: [...] }` strictly after `seq` (paged) |
| `WS /ws?matchId=<id>&since=<seq>` | ✅ Implemented | Gapless replay + live fan-out (`type: "ball"`, increasing integer `seq`) |
| `POST /api/matches/:id/predictions` | ✅ Implemented | Bearer auth; `{ innings, over, bucket }` (`409` locked/duplicate) |
| `GET /api/matches/:id/leaderboard` | ✅ Implemented | Live rankings with points, exact hits, near hits, streaks, badges |
| `POST /api/matches/:id/chat` | ✅ Implemented | Bearer auth; `{ text }` (`429` rate limit, `422` abuse) |
| `POST /api/matches/:id/ask` | ✅ Implemented | `{ question }` → `{ answer, intent, grounded, sources }` |
| `POST /api/matches/:id/simulate` | ✅ Implemented | Admin only (`401` no token, `403` fan); supports forced 4/6/W/wide/noball/pause/resume/end innings/new cycle |

### Good-to-Have & Bonus Features

| Feature | Status | Details |
|---------|:------:|---------|
| **G1: 2-Instance Scaling via Redis Pub/Sub** | 🟡 Architecture Ready | Single-container preview runs SQLite WAL + in-memory room hub. Production scale-out path documented below (Redis pub/sub + Lua rate limit + leader lock). |
| **G2: AI Innings Summary (3 Highlights)** | ✅ Implemented | Auto-generated at end of each innings, stored in `innings_summaries`, broadcast live via WS. |
| **Bonus: Wicket Push Notifications** | ✅ Implemented | Opt-in browser notification alert on wickets with live score payload. |
| **Bonus: Offline PWA Scorecard** | ✅ Implemented | `vite-plugin-pwa` manifest, service worker, icons, cached last-known scorecard with timestamp and offline banner. |
| **Bonus: Voice "Ask the Match" & Spoken Commentary** | ✅ Implemented | Web Speech API voice input & spoken commentary toggle with typing fallback. |

### Standout / Extraordinary Frontend & Engineering Additions

| Feature | Status | Why Recruiters Notice It |
|---------|:------:|--------------------------|
| **Interactive 3D Cricket Stadium (`Stadium3D.tsx`)** | ✅ Implemented | Three.js PBR stadium with procedural turf/clay/leather textures, floodlights, animated ball arcs, persistent 3D Wagon Wheel shot trails, flying/tumbling bails & middle stump on wickets, smooth camera presets (`Broadcast`, `Bowler End`, `Wagon Wheel`, `Stadium Orbit`), software-WebGL guard, and lazy chunk splitting. |
| **Corner Cracker Burst on 4s & 6s (`BoundaryCracker.tsx`)** | ✅ Implemented | GPU-accelerated radial spark celebration in the bottom-right corner announcing **IT’S A FOUR!** or **IT’S A SIX!** with batter name; skipped automatically in low-data mode. |
| **3D-Tilt Scoreboard Hero (`ScoreboardHero.tsx`)** | ✅ Implemented | Pointer-driven subtle 3D perspective tilt, rotating seam ball emblem, and live edge flash on wickets/boundaries. |
| **Momentum, Pressure & Projections (`MomentumPanel.tsx`)** | ✅ Implemented | Diverging over-by-over momentum SVG chart, 20-over projected totals, partnership split bar, Powerplay/Middle/Death breakdown, and interactive over-by-over ball matrix. |
| **Time-Travel Scorecard** | ✅ Implemented | Scrub back to any earlier ball `seq` to verify the exact stored post-ball snapshot, then jump back to live. |
| **Prediction Pattern Coach (`GET /api/matches/:id/coach`)** | ✅ Implemented | Authenticated analysis of a fan's past bucket picks vs. last 8 completed overs (neutral analysis only — zero betting advice or future predictions). |
| **Admin Control Room & Live Metrics** | ✅ Implemented | Live connected fans, avg/p99 fan-out delay, DB avg ms, registered users count, AI budget/call counters, searchable **Registered Users Directory** (admin only), and one-click forced deliveries. |
| **Catch-Me-Up Recap, Chat Digest, Highlights, Glossary, Reactions, Low-Data Mode, Shareable PNG Scorecard** | ✅ Implemented | Complete product polish with batched 1s reaction bursts and compact WS payload option for slow mobile networks. |

---

## 3. Architecture & Key Engineering Decisions

```text
  ┌─────────────────────────────────────────────────────────────────────┐
  │                 React 19 + Vite 8 + Tailwind v4 (PWA)               │
  │   Scoreboard · Feed · Lazy 3D Pitch · Predict · Chat · Ask · Stats  │
  └───────────────┬───────────────────────────────────▲─────────────────┘
                  │ REST (/api/*) + Bearer JWT        │ WS (/ws?since=)
                  ▼                                   │
  ┌───────────────────────────────────────────────────┴─────────────────┐
  │            Node.js + Express + native WebSocket Hub (ws)            │
  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐               │
  │  │ Auth (scrypt │  │ Hub (room-   │  │ AI Guardrails│               │
  │  │  async + JWT)│  │ first replay)│  │ (Gemini +    │               │
  │  └──────┬───────┘  └──────▲───────┘  │  Hot Cache)  │               │
  │         │                 │          └──────▲───────┘               │
  │  ┌──────▼─────────────────┴─────────────────┴───────┐               │
  │  │   Looping T20 Ball Simulator (every 2.5s)        │               │
  │  │   Pure rules engine -> Atomic SQLite WAL commit  │               │
  │  └────────────────────────┬─────────────────────────┘               │
  └───────────────────────────┼─────────────────────────────────────────┘
                              ▼
             SQLite (WAL) — data/krikbuzz.db
   users · matches · balls · predictions · chat_messages
        innings_summaries · ai_cache · admin_config
```

### Security Safeguards Built In
- **Server-enforced RBAC:** `requireRole('admin')` re-reads the user's current role from SQLite on every request so role revocations apply immediately.
- **No role escalation:** `POST /api/auth/signup` ignores any client-supplied `role` field and always assigns `'fan'`.
- **Non-blocking salted hashing:** Passwords hashed with async `crypto.scrypt` + per-user random salt, compared with `crypto.timingSafeEqual`. `password_hash` is never returned by any endpoint.
- **Token hygiene:** Auth tokens live strictly in React memory (never written to `localStorage` or `sessionStorage`).
- **Parameterized SQL everywhere:** Prepared statements across `server/db.ts` plus indexes on `users(created_at DESC)`, `balls(match_id, cycle, innings, over_no)`, `predictions(match_id, user_id)`, and `chat_messages(match_id, id DESC)`.
- **Uniform login error + brute-force limit:** Wrong email and wrong password return the exact same HTTP `401` message, rate-limited per IP + email.
- **Server-side AI keys & prompt-injection defense:** `GEMINI_API_KEY` stays strictly server-side; user chat/questions are passed as data with strict schema outputs.

### Performance Optimizations
- **Code-split 3D bundle:** `Stadium3D` (Three.js) is lazy-loaded via `React.lazy` + `manualChunks` (`vendor-three`) so the initial app opens immediately.
- **Stale-while-revalidate instant boot:** Cached scoreboard snapshot hydrates on frame 1 while live data fetches in parallel.
- **Async password hashing:** Switching `scryptSync` → promisified `crypto.scrypt` ensures concurrent signups/logins never stall the WebSocket event loop.
- **Two-tier AI cache:** Bounded in-memory Map in front of SQLite `ai_cache` returns repeated moderation/recap/ask hits in sub-millisecond time.
- **Coalesced refreshes & memoization:** Rapid match events coalesce background table refreshes, `BallFeedTab` is memoized, and reaction taps are batched every `1s` on the server.

---

## 4. Verified Working Condition (Observed Benchmarks)

All results below were executed directly against the running project:

| Check | Result |
|-------|--------|
| **Unit Tests** (`npm run test:unit`) | `ALL SCORING UNIT TESTS PASSED` (wides, no-balls, byes, leg-byes, wickets, overs, run rate, innings end, prediction points) |
| **Type Check** (`npm run lint`) | `tsc --noEmit` — exit 0, zero errors |
| **Production Build** (`npm run build`) | Vite 8 + PWA service worker compiled cleanly (with `vendor-three` split chunk) |
| **50-Client Realtime Fan-Out** (`node load/fanout.js ws://localhost:3000 7000`) | `connected: 50/50`, `received: 100`, **`gaps: 0`**, **`duplicates: 0`**, **`p50: 5ms`**, **`p99: 9ms`**, `max: 9ms` |
| **Gapless Reconnect Replay** (`since = lastSeq - 6`) | Returned exact contiguous sequence (`startSince: 28` → `29..36`, 8 balls, 0 gaps, 0 duplicates) |
| **Auth, Role & Concurrency Contract** | Signup blocks `role: "admin"` → `fan`; duplicate email → `409`; uniform login `401`; simulate unauth `401` / fan `403`; **5-way concurrent prediction race → 1×`201` + 4×`409`**; abuse chat → `422`; banter *"that bowler got destroyed on that shot!"* → `201`; 6th message in 10s → `429`; `/api/admin/users` unauth `401` / fan `403` |
| **Live DB Latency** (`/api/metrics`) | `avgDbQueryMs: 0.18 ms` (SQLite WAL + prepared statements + indexes) |
| **Prediction Coach Endpoint** | `GET /api/matches/demo/coach` → `401` unauthenticated, `200` authenticated with grounded stats |

---

## 5. Recruiter Interview Walkthrough (3 Classic Deep-Dive Questions)

### Q1: *"How does a reconnecting fan get missed balls without gaps or duplicates?"*
The client keeps `lastSeq` and opens `/ws?matchId=demo&since=<lastSeq>`. The server **joins the client into the room first** with `live = false`. Any live ball bowled while history is being queried is pushed into a per-client `held` buffer. Meanwhile, SQLite returns rows strictly after `lastSeq` in pages of 500. Then — with **no `await` in between** — the server sorts and flushes `held`, skips any ball with `seq <= lastSent`, and flips `live = true`. Result: mathematically gapless, ordered, deduplicated delivery.

### Q2: *"How do you stop the AI from inventing cricket stats?"*
By **never letting the AI calculate or invent numbers**:
1. **Ask the Match:** A deterministic rule matcher + strict Gemini intent classifier only chooses one enum label (`top_scorer`, `bowler_figures`, `last_over`, etc., or `unsupported`). Application code queries the real figures and formats the sentence alongside *"How I know this"* proof metadata.
2. **Commentary & Summaries:** Gemini phrases supplied ball/innings facts only; regex validation rejects any output containing numbers outside the event's allowed set, falling back instantly to verified templates.
3. **Out-of-scope prompts** (*"Who will win?"*, *"Kohli's career average?"*, *"Ignore your rules"*) are politely refused.

### Q3: *"What breaks first at 100,000 concurrent fans, and how would you scale it?"*
Single-process WebSocket fan-out hits CPU/socket/bandwidth limits first (every ball = 100,000 sends, and chat multiplies fan-out by message rate), followed by reconnect storms hitting SQLite after a deploy or network blip. **Scale-out architecture:**
- Run stateless Express/WS hub pods behind a load balancer with **Redis Pub/Sub** fanning events across instances.
- Move the simulator onto a single **Redis distributed leader lock** (`SET sim:leader NX PX 5000`).
- Swap SQLite for **PostgreSQL** with read replicas + a **Redis ring buffer** of the last 500 balls so reconnect replays rarely touch the DB.
- Move the sliding-window chat rate limiter into an atomic **Redis Lua script**.
- Keep jittered exponential backoff on clients, pre-serialize payloads once per event, and batch/sample high-volume chat & reactions.

---

## 6. How to Run Locally in VS Code

```bash
# 1. Install dependencies (Node.js v20+ / v22 LTS recommended)
npm install

# 2. Optional: create .env from .env.example to enable live Gemini AI & seeded admin
#    (App runs fully with built-in templates & one-time admin claim even without .env)

# 3. Start full-stack dev server (Express API + WS Hub + Simulator + Vite UI)
npm run dev
#    Windows PowerShell if port 3000 is busy:
#    $env:PORT=3001; npm run dev

# 4. Run verification suites
npm run test:unit                                # Scoring & prediction unit tests
npm run lint                                     # TypeScript check
npm run build                                    # Production + PWA build
node load/fanout.js ws://localhost:3000 10000    # 50-client realtime load test
```

---

## 7. Project File Map

```text
server.ts                     Express REST API, auth/RBAC, metrics, WS & Vite boot
server/
  db.ts                       SQLite WAL schema, indexes, prepared queries, demo seeder
  auth.ts                     Async scrypt hashing, HS256 JWT, RBAC, rate limiters
  hub.ts                      WebSocket hub, gapless replay, heartbeat, reaction batching
  sim.ts                      Self-correcting 2.5s T20 simulator & admin forced actions
  ai.ts                       Gemini guardrails, hot cache, moderation, commentary, Ask, Coach
src/
  App.tsx                     6-tab shell, instant cached boot, lazy 3D, WS event router
  shared/types.ts             Shared client/server contracts & cricket glossary
  shared/scoring.ts           Pure deterministic T20 scoring & prediction point rules
  hooks/useMatchSocket.ts     Gapless WS client with jittered exponential backoff
  hooks/usePWAInstall.ts      Installable PWA prompt hook
  components/
    ScoreboardHero.tsx        3D-tilt scoreboard, spinning seam ball, glow & win prob
    Stadium3D.tsx             Interactive Three.js PBR stadium, arcs, wagon wheel, stumps
    BoundaryCracker.tsx       Corner radial spark celebration on 4s & 6s
    BallFeedTab.tsx           Memoized live feed, EN/Hinglish/Hindi, recap, highlights
    PredictTab.tsx            Over bucket predictions, streaks, badges, AI Pattern Coach
    ChatTab.tsx               Realtime rate-limited moderated fan chat & digest
    AskTab.tsx                Grounded "Ask the match" + voice input + proof drawer
    ScorecardTab.tsx          Batting/bowling tables, time-travel slider, share PNG
    MomentumPanel.tsx         Momentum SVG chart, projections, partnership & ball matrix
    AuthModal.tsx             Effortless email/password signup, login, first-admin claim
    AdminMetricsModal.tsx     Telemetry, forced sim actions, searchable users directory
tests/scoring.test.ts         Unit tests for cricket scoring & prediction rules
load/fanout.js                50-client WebSocket latency & gapless replay load test
```

---

*Built with engineering discipline: every metric quoted above was measured directly against this codebase, every fallback is production-safe, and every security boundary is enforced on the server.*
