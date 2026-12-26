# 🏏 Krikbuzz Live AI

### Real-Time Cricket Experience Powered by Artificial Intelligence

![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?style=for-the-badge&logo=express&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white)
![Gemini](https://img.shields.io/badge/Gemini_AI-8E75B2?style=for-the-badge&logo=googlegemini&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-000000?style=for-the-badge&logo=threedotjs&logoColor=white)
![Render](https://img.shields.io/badge/Render-46E3B7?style=for-the-badge&logo=render&logoColor=black)

Krikbuzz Live AI is a full-stack, real-time cricket platform that combines live match simulation, interactive 3D visualization, AI-assisted commentary, intelligent match insights and community engagement.

It enables cricket fans to experience a continuously simulated T20 match, participate in predictions, interact through live chat and explore match statistics in real time.

---

## Reviewer access

[Architecture diagram, data model and trade-offs](ARCHITECTURE.md) · [Environment template](.env.example)

| Role | How to test |
| --- | --- |
| Visitor | Open the live demo without signing in. Watch a delivery and ask “What is the score?” |
| Fan | Open Sign In, choose registration and create a disposable fan account with a unique email and password. Sign in with those details to predict an over or use chat. |
| Admin | For local testing, copy `.env.example` to `.env`, set `DB_PATH=./data/reviewer.db`, choose a fresh `JWT_SECRET` and set `ADMIN_EMAIL` and `ADMIN_PASSWORD` before startup. Sign in with those values. Live admin credentials are private. |

## AI usage log

| Tool | Use | Verification or limitation |
| --- | --- | --- |
| ChatGPT / Codex | Assisted with project planning, code examples, debugging, documentation, deployment guidance and testing. | Scoring assertions and a production build passed during review. A live reconnect recovered deliveries 222–224 after 221. |
| Google Gemini API | Optional runtime support for commentary, question classification, moderation, summaries and coaching. | Template commentary and rule-based answers can work without a successful model call. The live test found that “How many wickets have fallen?” was refused. |

## 📑 Table of Contents

- [Problem Statement](#-problem-statement)
- [Project Objectives](#-project-objectives)
- [Key Features](#-key-features)
- [Requirements Coverage](#-requirements-coverage)
- [Technology Stack](#-technology-stack)
- [System Architecture](#-system-architecture)
- [How It Works](#-how-it-works)
- [Artificial Intelligence](#-artificial-intelligence)
- [Database Design](#-database-design)
- [Installation](#-installation)
- [Environment Variables](#-environment-variables)
- [API Documentation](#-api-documentation)
- [Testing](#-testing)
- [Deployment](#-deployment)
- [Future Enhancements](#-future-enhancements)

---

## 🎯 Problem Statement

Develop a real-time cricket match platform where multiple users can simultaneously follow a continuously simulated cricket match, receive instant score updates, participate in predictions, communicate with other fans and interact with AI-powered match insights.

The platform must address the following engineering challenges.

- Delivering synchronized match updates to multiple connected users.
- Maintaining correct cricket scoring rules.
- Recovering missed deliveries after network interruptions.
- Preventing duplicate predictions and unauthorized actions.
- Providing accurate, match-grounded AI responses.
- Supporting secure authentication and role-based access.
- Delivering a responsive experience across mobile and desktop devices.

---

## 🚀 Project Objectives

- Build a continuously running T20 cricket simulator.
- Deliver real-time updates through WebSockets.
- Maintain reliable and consistent match history.
- Integrate AI-assisted cricket commentary.
- Enable interactive fan participation.
- Provide an immersive 3D cricket experience.
- Support secure authentication and authorization.
- Design an architecture that can be extended for larger audiences.

---

## ✨ Key Features

### 🏏 1. Real-Time Cricket Match Simulator

- Continuously simulated T20 cricket matches.
- Automated ball-by-ball delivery generation.
- Two-innings match lifecycle.
- Automatic match restart after completion.
- Strike rotation and bowling changes.
- Wides, no-balls, byes and leg-byes.
- Free-hit and wicket handling.
- Configurable simulation speed.
- Persistent match history.

### 📊 2. Live Scoreboard and Scorecard

- Real-time runs and wickets.
- Current run rate and required run rate.
- Batting and bowling statistics.
- Partnership tracking.
- Ball-by-ball match history.
- Recent delivery indicators.
- Historical scorecard exploration.
- Match highlights and momentum analysis.

### ⚡ 3. Real-Time WebSocket Communication

- Server-driven score updates.
- Automatic reconnection.
- Missed-ball recovery.
- Sequence-based duplicate prevention.
- Live viewer tracking.
- Low-data mode.
- Connection status monitoring.

### 🤖 4. AI-Powered Cricket Commentary

- Gemini AI integration.
- Context-aware commentary for selected match events.
- English, Hindi and Hinglish commentary.
- Asynchronous commentary generation.
- Template fallback during AI service interruptions.
- Configurable daily AI usage budget.

### 💬 5. Ask the Match

Users can ask natural-language questions about the ongoing match.

| Example Question | Expected Behaviour |
|---|---|
| What is the current score? | Retrieves the latest match score |
| Who is the top scorer? | Identifies the leading batter |
| What is the current run rate? | Returns the calculated run rate |
| How many balls are remaining? | Calculates remaining legal deliveries |
| What happened in the last over? | Retrieves completed-over information |
| Who will win the match? | Refuses to present a future result as a fact |

The system retrieves statistics from stored match data to reduce AI hallucinations.

### 🎮 6. Interactive 3D Cricket Stadium

- Three.js-based stadium visualization.
- Interactive camera controls.
- Simulated ball trajectories.
- Delivery-based visual effects.
- Boundary celebrations.
- Three-dimensional pitch representation.

The visualization illustrates simulated deliveries using generated trajectories.

### 🔮 7. Match Predictions and Leaderboard

Fans can predict the number of runs scored in an upcoming over.

| Prediction | Run Range |
|---|---|
| Low-scoring over | 0–5 runs |
| Moderate-scoring over | 6–10 runs |
| High-scoring over | 11+ runs |

#### Points System

| Prediction Result | Points Awarded |
|---|---:|
| Exact prediction | +10 |
| Adjacent prediction range | +3 |
| Incorrect distant range | 0 |

Additional features include:

- One prediction per user per over.
- Server-side prediction locking.
- Automatic points calculation.
- Live leaderboard updates.
- Prediction history.
- Streaks and achievement badges.

### 💬 8. Live Fan Chat

- Real-time community interaction.
- Authenticated messaging.
- Emoji reactions.
- Local abusive-language filtering.
- Optional AI-assisted moderation.
- Message history.
- Rate limiting of five messages per ten seconds per user.

### 🔐 9. Authentication and Authorization

- User registration and login.
- JWT-based authentication.
- Secure password hashing using scrypt.
- Role-based access control.
- Protected administrative endpoints.
- Login rate limiting.

### 🛠️ 10. Admin Control Panel

Administrators can manage the match through dedicated controls.

- Pause and resume simulation.
- Trigger sixes, fours and wickets.
- Generate wides and no-balls.
- Adjust simulation speed.
- End an innings.
- Restart the match cycle.
- Monitor connected users.
- View system performance metrics.
- View registered users.

### 📱 11. Progressive Web App Features

- Responsive mobile-first interface.
- Dark and light themes.
- Offline scorecard snapshots.
- Voice-based match questions.
- Text-to-speech commentary.
- Browser wicket notifications.
- Installable application support.

Browser-dependent features require compatible devices and appropriate permissions.

---

## 📋 Requirements Coverage

| ID | Requirement | Implementation |
|---|---|---|
| SIM | Match Simulator | ✅ Implemented |
| M1 | Authentication and Roles | ✅ Implemented |
| M2 | Live Scoreboard and Ball Feed | ✅ Implemented |
| M3 | Real-Time Updates and Catch-Up | ✅ Implemented |
| M4 | Predictions and Leaderboard | ✅ Implemented |
| M5 | Fan Chat and Moderation | 🟡 Local filters and optional AI moderation |
| M6 | AI Commentary | 🟡 Selective AI generation with fallback |
| M6 | Ask the Match | ✅ Rule-based and AI-assisted intent routing |
| M7 | Responsive User Experience | ✅ Implemented |
| G1 | Multi-Server Redis Scaling | 🔵 Planned |
| G2 | Innings Summary | ✅ Statistical highlights with optional AI rewriting |
| Bonus | Offline Scorecard | ✅ Implemented |
| Bonus | Voice Questions | ✅ Implemented |
| Bonus | Wicket Notifications | ✅ In-browser notifications |
| Extra | Interactive 3D Stadium | ✅ Implemented |

### Status Legend

- ✅ Implemented in the codebase
- 🟡 Partial or dependent on external AI services
- 🔵 Planned enhancement

Implementation status describes the available code. Hosted performance targets and browser-dependent functionality require separate validation.

---

## 🛠️ Technology Stack

### Frontend

| Technology | Purpose |
|---|---|
| React 19 | Component-based user interface |
| TypeScript | Type safety and maintainability |
| Tailwind CSS | Responsive styling |
| Vite | Development and production builds |
| Three.js | 3D cricket visualization |
| Lucide React | Interface icons |
| PWA | Offline support and installation |

### Backend

| Technology | Purpose |
|---|---|
| Node.js | Server-side runtime |
| Express.js | REST API development |
| WebSockets (ws) | Real-time communication |
| Zod | Request validation |
| JOSE | JWT creation and verification |
| Node.js Crypto | Password hashing |

### Database and Artificial Intelligence

| Technology | Purpose |
|---|---|
| SQLite | Match and user data storage |
| better-sqlite3 | Database operations and transactions |
| SQLite WAL | Write-ahead logging |
| Google Gemini API | AI-assisted features |
| Google GenAI SDK | Gemini integration |

### Deployment and Development

| Technology | Purpose |
|---|---|
| Render | Full-stack application hosting |
| GitHub | Source code management |
| npm | Dependency management |
| Git | Version control |

---

## 🏗️ System Architecture

```mermaid
flowchart TD

    A[Cricket Fans and Admins] --> B[React Frontend]

    B --> C[REST API]
    B <--> D[WebSocket Hub]

    C --> E[Node.js and Express Server]

    E --> F[Authentication Service]
    E --> G[Match Simulator]
    E --> H[Prediction Engine]
    E --> I[Chat Service]
    E --> J[AI Service]

    G --> K[Cricket Scoring Engine]

    F --> L[(SQLite Database)]
    H --> L
    I --> L
    K --> L
    J --> L

    J <--> M[Google Gemini API]

    G --> D
    H --> D
    I --> D
    J --> D

    D --> B
```

### Core Architecture Principles

- The database maintains the authoritative match state.
- Every delivery receives a unique, increasing sequence number.
- WebSockets distribute committed match updates.
- AI processing runs asynchronously.
- Database transactions protect scoring consistency.
- Server-side authorization protects administrative actions.

---

## ⚙️ How It Works

### Step 1 — Match Initialization

The server initializes the SQLite database, creates the required tables and prepares the demo cricket match.

The default match features two simulated teams.

- Mumbai Mavericks
- Bengaluru Strikers

### Step 2 — Delivery Generation

The match simulator periodically generates a delivery using a seeded pseudo-random algorithm.

Possible outcomes include:

- Dot ball
- Single
- Double
- Four
- Six
- Wicket
- Wide
- No-ball
- Bye
- Leg-bye

### Step 3 — Score Calculation

The scoring engine updates team totals, batter statistics, bowler figures, strike rotation and innings status.

#### Current Run Rate

```text
Current Run Rate = (Total Runs × 6) / Legal Balls
```

#### Required Run Rate

```text
Required Run Rate = (Runs Required × 6) / Remaining Legal Balls
```

#### Strike Rate

```text
Strike Rate = (Runs Scored / Balls Faced) × 100
```

#### Economy Rate

```text
Economy Rate = (Runs Conceded × 6) / Legal Balls Bowled
```

### Step 4 — Database Transaction

The server performs the following operations within a transaction for a normal delivery.

1. Saves the generated ball.
2. Stores the updated match state.
3. Updates the sequence number.
4. Calculates prediction points when an over finishes.
5. Commits the transaction.

### Step 5 — Real-Time Broadcast

After a successful database commit, the WebSocket server broadcasts the delivery to connected viewers.

### Step 6 — AI Processing

The commentary service generates or selects an appropriate commentary line.

Eligible deliveries can receive enhanced Gemini commentary through a separate asynchronous update.

### Step 7 — Automatic Match Continuation

When both innings are completed, a new match cycle starts while the sequence number continues increasing.

---

## 🔄 WebSocket Reconnection Mechanism

Every delivery is assigned an increasing sequence number called `seq`.

Consider the following scenario.

| Event | Sequence Number |
|---|---:|
| Last delivery received | 50 |
| Internet connection lost | 50 |
| Server continues generating deliveries | 51–57 |
| User reconnects | 57 |
| Missing deliveries recovered | 51–57 |
| Next live delivery | 58 |

The client reconnects using:

```text
/ws?matchId=demo&since=50
```

The server retrieves saved deliveries after sequence 50, sends them in order and transitions the connection back to live updates.

This mechanism supports recovery from temporary network interruptions.

---

## 🤖 Artificial Intelligence

Krikbuzz integrates Google Gemini through the Google GenAI SDK.

### AI Capabilities

| Feature | Functionality |
|---|---|
| AI Commentary | Generates contextual commentary for selected deliveries |
| Ask the Match | Assists with question classification |
| Chat Moderation | Reviews potentially inappropriate messages |
| Innings Summary | Rewrites statistical highlights |
| Match Recap | Produces match summaries |
| Prediction Coach | Provides prediction-related insights |
| Chat Digest | Summarizes recent fan discussions |

### Reducing AI Hallucinations

The application uses a structured approach to factual match questions.

```mermaid
flowchart LR
    A[User Question] --> B[Intent Detection]
    B --> C{Supported Question?}
    C -->|Yes| D[Retrieve Match Data]
    D --> E[Calculate Statistics]
    E --> F[Return Grounded Answer]
    C -->|No| G[Return Refusal]
```

- Common questions are identified using predefined rules.
- Gemini can assist with unfamiliar question phrasing.
- Match statistics are retrieved from stored data.
- Numerical calculations are performed by application code.
- Unsupported questions can receive a refusal.
- Commentary falls back to templates when AI services are unavailable.

---

## 🗄️ Database Design

The application uses SQLite with Write-Ahead Logging enabled.

### Database Tables

| Table | Description |
|---|---|
| `users` | User accounts and authentication information |
| `matches` | Current match state and sequence information |
| `balls` | Individual deliveries and score snapshots |
| `predictions` | User predictions, actual results and points |
| `chat_messages` | Accepted fan messages |
| `innings_summaries` | Completed innings summaries |
| `ai_cache` | Reusable AI responses |
| `admin_config` | Administrative configuration |

### Database Relationships

```mermaid
erDiagram
    USERS ||--o{ PREDICTIONS : submits
    USERS ||--o{ CHAT_MESSAGES : sends
    MATCHES ||--o{ BALLS : contains
    MATCHES ||--o{ PREDICTIONS : receives
    MATCHES ||--o{ CHAT_MESSAGES : contains
    MATCHES ||--o{ INNINGS_SUMMARIES : generates
```

### Data Integrity

- Composite primary keys prevent duplicate predictions.
- Database transactions maintain scoring consistency.
- Foreign keys maintain table relationships.
- Historical score snapshots enable match replay.
- Sequence numbers preserve delivery ordering.

---

## 📂 Project Structure

```text
Krikbuzz-Live-AI/
│
├── public/                     # Static assets and application icons
│
├── src/
│   ├── assets/                 # Images and visual assets
│   ├── components/             # React UI components
│   │   ├── ScoreboardHero.tsx
│   │   ├── ScorecardTab.tsx
│   │   ├── BallFeedTab.tsx
│   │   ├── Stadium3D.tsx
│   │   ├── ChatTab.tsx
│   │   ├── PredictTab.tsx
│   │   ├── AskTab.tsx
│   │   └── AuthModal.tsx
│   │
│   ├── hooks/
│   │   ├── useMatchSocket.ts
│   │   └── usePWAInstall.ts
│   │
│   ├── shared/
│   │   ├── scoring.ts          # Cricket scoring logic
│   │   ├── types.ts            # Shared TypeScript definitions
│   │   └── i18n.ts             # Language support
│   │
│   └── App.tsx                 # Main application interface
│
├── server/
│   ├── ai.ts                   # Gemini integration
│   ├── auth.ts                 # Authentication and authorization
│   ├── db.ts                   # SQLite database operations
│   ├── hub.ts                  # WebSocket communication
│   └── sim.ts                  # Match simulator
│
├── tests/
│   └── scoring.test.ts         # Scoring unit tests
│
├── load/
│   └── fanout.js               # WebSocket load test
│
├── server.ts                   # Main Express server
├── package.json
├── package-lock.json
├── vite.config.ts
├── tsconfig.json
├── .env.example
├── PROJECT_WALKTHROUGH.md
└── README.md
```

---

## 💻 Installation

### Prerequisites

Ensure the following software is installed.

- Node.js 24.x recommended
- npm
- Git
- Visual Studio Code or another code editor

### 1. Clone the Repository

```bash
git clone https://github.com/thanyaramesh09/Krikbuzz-Live-AI.git
```

### 2. Navigate to the Project

```bash
cd Krikbuzz-Live-AI
```

### 3. Install Dependencies

```bash
npm ci
```

### 4. Configure Environment Variables

Create a `.env` file in the root directory using the configuration described below.

### 5. Start the Development Server

```bash
npm run dev
```

### 6. Open the Application

```text
http://localhost:3000
```

### Production Build

```bash
npm run build
```

### Start Production Server on Linux

```bash
npm start
```

### Start Production Server on Windows PowerShell

```powershell
$env:NODE_ENV="production"
npx tsx server.ts
```

---

## 🔑 Environment Variables

Create a `.env` file in the project root.

```env
PORT=3000

DB_PATH=./data/local-demo.db

JWT_SECRET=your_secure_random_secret

ADMIN_EMAIL=your_admin_email
ADMIN_PASSWORD=your_secure_admin_password

GEMINI_API_KEY=your_gemini_api_key

BALL_INTERVAL_MS=2500

LLM_DAILY_BUDGET=400
```

Replace all placeholder credentials with your own values.

| Variable | Description |
|---|---|
| `PORT` | Application server port |
| `DB_PATH` | SQLite database location |
| `JWT_SECRET` | Secret used to sign authentication tokens |
| `ADMIN_EMAIL` | Administrator email address |
| `ADMIN_PASSWORD` | Administrator password |
| `GEMINI_API_KEY` | Google Gemini API credential |
| `BALL_INTERVAL_MS` | Time between scheduled simulator ticks |
| `LLM_DAILY_BUDGET` | Daily AI request budget per process |

Generate a secure JWT secret using:

```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

Obtain a Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey).

> **Security:** Never commit API keys, passwords, JWT secrets or runtime database files to GitHub. Configure administrator credentials before exposing a fresh installation publicly.

The core cricket simulation can operate without a Gemini API key through built-in fallback functionality.

---

## 📡 API Documentation

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/signup` | Register a new user |
| POST | `/api/auth/login` | Authenticate a user |
| GET | `/api/auth/me` | Retrieve authenticated user details |
| GET | `/api/admin/users` | Retrieve registered users as admin |

### Match Management

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Server health check |
| GET | `/api/matches` | Retrieve available matches |
| GET | `/api/matches/:id` | Retrieve current match state |
| GET | `/api/matches/:id/balls` | Retrieve delivery history |
| GET | `/api/matches/:id/scorecard` | Retrieve historical scorecard by sequence |
| GET | `/api/matches/:id/highlights` | Retrieve match highlights |
| GET | `/api/matches/:id/summary` | Retrieve innings summaries |
| POST | `/api/matches/:id/simulate` | Control match simulation as admin |

### Predictions and Leaderboard

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/matches/:id/predictions` | Submit a prediction |
| GET | `/api/matches/:id/predictions/me` | Retrieve personal predictions |
| GET | `/api/matches/:id/leaderboard` | Retrieve leaderboard |
| GET | `/api/matches/:id/coach` | Retrieve prediction insights |

### Chat and AI

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/matches/:id/chat` | Retrieve chat messages |
| POST | `/api/matches/:id/chat` | Send a message |
| POST | `/api/matches/:id/ask` | Ask a match-related question |
| POST | `/api/matches/:id/reactions` | Send a reaction |
| GET | `/api/matches/:id/recap` | Retrieve match recap |
| GET | `/api/matches/:id/chat/digest` | Retrieve chat summary |

### WebSocket Endpoint

```text
wss://krikbuzz-live-ai-k3p4.onrender.com/ws?matchId=demo
```

### Example Prediction Request

```json
{
  "innings": 1,
  "over": 5,
  "bucket": "6-10"
}
```

### Example AI Question

```json
{
  "question": "Who is the top scorer?"
}
```

### HTTP Response Codes

| Status Code | Meaning |
|---|---|
| 200 | Successful request |
| 201 | Resource created |
| 400 | Invalid request |
| 401 | Authentication required |
| 403 | Insufficient permissions |
| 404 | Resource not found |
| 409 | Duplicate or locked prediction |
| 422 | Message rejected by moderation |
| 429 | Rate limit exceeded |

---

## 🔒 Security Features

- JWT-based user authentication.
- Salted scrypt password hashing.
- Role-based access control.
- Server-side administrator authorization.
- Zod input validation.
- Parameterized SQL queries.
- Login attempt rate limiting.
- Chat message rate limiting.
- Duplicate prediction prevention.
- Server-side AI credential management.

---

## 🧪 Testing

### Run Scoring Unit Tests

```bash
npm run test:unit
```

### Run TypeScript Validation

```bash
npm run lint
```

### Verify Production Build

```bash
npm run build
```

### Run WebSocket Load Test

Start the local server and open a second terminal.

```bash
node load/fanout.js ws://localhost:3000 30000
```

The load testing script creates 50 simultaneous WebSocket clients.

### Test Coverage

| Test Area | Validation |
|---|---|
| Cricket scoring | Runs, overs and run rate |
| Illegal deliveries | Wides and no-balls |
| Free hits | Dismissal restrictions |
| Strike rotation | Odd runs and over completion |
| Predictions | Bucket classification and points |
| Win probability | Boundary conditions |
| WebSocket fan-out | Concurrent message delivery |
| Sequence tracking | Missing and duplicate deliveries |

### Performance Targets

| Metric | Target |
|---|---|
| Concurrent viewers | 50 or more |
| Live delivery latency | Under 1 second |
| Missing deliveries | 0 |
| Duplicate deliveries | 0 |
| Scheduled delivery interval | 3 seconds or less |

The scoring unit tests and production build have passed during development. Hosted performance targets require separate measurement on the deployed environment.

---

## ⚡ Performance Optimizations

- WebSocket-based event distribution.
- Database-backed delivery replay.
- Asynchronous AI processing.
- Commentary fallback mechanisms.
- SQLite Write-Ahead Logging.
- Prepared database statements.
- Transaction-based prediction settlement.
- Lazy loading of Three.js components.
- Low-data WebSocket mode.
- AI response caching.
- Exponential reconnection backoff.
- Limited in-memory frontend delivery history.

---

## ☁️ Deployment

The full-stack application is deployed on Render.

### Deployment Configuration

| Setting | Value |
|---|---|
| Hosting Provider | Render |
| Service Type | Web Service |
| Runtime | Node.js |
| Branch | main |
| Build Command | `npm ci --include=dev && npm run build` |
| Start Command | `npm start` |
| Health Check | `/api/health` |

### Production URL

**[https://krikbuzz-live-ai-k3p4.onrender.com/](https://krikbuzz-live-ai-k3p4.onrender.com/)**

The Express server serves the production React frontend, REST APIs and WebSocket connections through a single application service.

A persistent storage volume is required to preserve SQLite data across hosting redeployments and instance replacements.

---

## ⚠️ Current Limitations

- The platform uses simulated cricket matches.
- AI commentary is selectively generated for significant deliveries to manage API usage.
- Gemini functionality depends on API availability, model access and usage limits.
- The current WebSocket architecture operates within a single server process.
- Offline mode displays previously saved match information.
- Wicket notifications currently depend on browser permissions and an open application.
- Voice recognition support varies across browsers.
- Free hosting instances may experience inactivity-related startup delays and temporary storage limitations.

---

## 🔮 Future Enhancements

- [ ] Redis Pub/Sub for multi-server synchronization.
- [ ] Distributed WebSocket infrastructure.
- [ ] PostgreSQL for larger production workloads.
- [ ] Integration with authorized live cricket data providers.
- [ ] Advanced machine learning-based match analytics.
- [ ] Personalized AI cricket assistant.
- [ ] Fantasy cricket integration.
- [ ] Background push notifications.
- [ ] Extended automated integration testing.
- [ ] CI/CD pipeline using GitHub Actions.
- [ ] Multiplayer private watch rooms.
- [ ] Advanced tournament and player analytics.

---

## 📚 Engineering Documentation

Additional technical explanations are available in the engineering walkthrough.

The document covers:

- System design decisions.
- Cricket simulation logic.
- Database transactions.
- WebSocket reconnection.
- AI grounding techniques.
- Security mechanisms.
- Performance testing.
- Scalability considerations.

### [📖 Read the Complete Engineering Walkthrough](PROJECT_WALKTHROUGH.md)

---

## 👩‍💻 Developer

### Thanya Ramesh

**Project:** Krikbuzz Live AI

**Domain:** Full-Stack Development | Artificial Intelligence | Real-Time Systems

**GitHub:** [thanyaramesh09](https://github.com/thanyaramesh09)

**Live Application:** [Krikbuzz Live AI](https://krikbuzz-live-ai-k3p4.onrender.com/)

---

### ⭐ If you find this project interesting, consider starring the repository.

---

<div align="center">

**Krikbuzz Live AI**

Every Ball. Every Moment. Every Fan.

Built with React, TypeScript, Node.js, Three.js and Gemini AI.

</div>
