# Krikbuzz Live AI architecture

[Live demo](https://krikbuzz-live-ai-k3p4.onrender.com/) · [Setup and test access](README.md)

One Node.js process runs a simulated T20 match for all viewers. Express serves the React build and HTTP routes. WebSockets deliver updates on the same host.

## System diagram

```mermaid
flowchart LR
    Browser[React and Three.js] -->|HTTP| API[Express routes]
    API -->|Read and write| DB[(SQLite)]
    Timer[Simulator] --> Rules[Scoring engine]
    Rules -->|Transaction| DB
    Timer -->|After commit| Hub[WebSocket hub]
    DB -->|Replay missed balls| Hub
    Hub -->|Live events| Browser
    Timer -->|Commentary| AI[AI service]
    API -->|Questions and moderation| AI
    AI -->|Optional| Gemini[Gemini API]
    AI -->|Commentary by sequence| Hub
```

## Data model

| Table | Role and relationships |
| --- | --- |
| users | Account ID, unique email, password hash and role. One user can submit many predictions and chat messages. |
| matches | Match ID, latest sequence, cycle and serialized state. The demo uses the same ID across games. |
| balls | Each match and sequence pair identifies one delivery, its outcome, commentary and score snapshot. |
| predictions | User, match, cycle, innings and over form the primary key. A row stores the chosen range, actual runs and points. |
| chat_messages | Links an accepted message to its author and match. |
| innings_summaries | Stores the highlights for a match, cycle and innings. |
| ai_cache | Stores reusable responses by key and timestamp. |
| admin_config | Stores administrative configuration. |

## Delivery and recovery

[The simulator](server/sim.ts) calls the [scoring engine](src/shared/scoring.ts). A wide increments the sequence and adds runs without consuming a legal ball. The transaction saves the ball, updates the match and settles predictions for a completed over. Exact predictions earn 10 points and adjacent ranges earn 3.

After commit, the [hub](server/hub.ts) broadcasts the score. A reconnecting client sends its last sequence in `/ws?matchId=demo&since=50`. The hub replays later rows in batches of 500, sorts buffered deliveries and switches to live delivery. Both ends skip repeated sequence numbers.

## Decisions and trade-offs

- **SQLite with WAL** keeps setup simple and supports atomic scoring. Synchronous writes can delay a busy server. Durable hosting requires persistent storage.
- **One simulator** keeps viewers synchronized. Multiple instances would need one elected writer, shared storage and a message relay such as Redis. This is future work.
- **Asynchronous commentary** lets scores arrive even if Gemini is slow. Every delivery gets template text. Fours, sixes and wickets can get enhanced text when viewers, credentials and budget permit.
- **Match questions** use rules or optional model classification to select a calculation over saved data. Unrecognized wording can still cause a refusal.
- **Access control** uses scrypt password hashes and signed JWTs. The server checks admin roles before applying simulation controls. In-memory rate limits reset on restart.
