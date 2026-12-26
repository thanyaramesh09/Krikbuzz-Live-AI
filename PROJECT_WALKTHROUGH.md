# 🏏 Krikbuzz Live AI — Project Walkthrough

### Understanding the Application, Architecture and Implementation

[![Live Demo](https://img.shields.io/badge/Live_Demo-Visit_Application-2ea44f?style=for-the-badge)](https://krikbuzz-live-ai-k3p4.onrender.com/)
[![Documentation](https://img.shields.io/badge/Documentation-README-blue?style=for-the-badge)](README.md)

**Developer:** Thanya Ramesh

**Domain:** Full-Stack Development | Artificial Intelligence | Real-Time Systems

---

## 1. 📌 Project Overview

Krikbuzz Live AI is a real-time cricket application that simulates a T20 cricket match and allows multiple users to follow the same match simultaneously.

Users can watch live scores, explore an interactive 3D stadium, predict upcoming overs, participate in fan chat and ask questions about the ongoing match.

The application automatically generates cricket deliveries, calculates scores, stores match information and broadcasts updates to connected users.

### Quick Access

| Resource | Link |
|---|---|
| 🌐 Live Application | [Open Krikbuzz Live AI](https://krikbuzz-live-ai-k3p4.onrender.com/) |
| 💻 Source Code | [GitHub Repository](https://github.com/thanyaramesh09/Krikbuzz-Live-AI) |
| 📖 Documentation | [README.md](README.md) |
| 📡 Server Health | [Check API Status](https://krikbuzz-live-ai-k3p4.onrender.com/api/health) |

---

## 2. 🚀 Explore the Application in Two Minutes

Follow these steps to experience the main features of the application.

| Step | Action | Expected Result |
|---|---|---|
| 1 | Open the live application | View the ongoing cricket match |
| 2 | Observe the scoreboard | Scores update automatically |
| 3 | Open the 3D Pitch | Explore the stadium and ball trajectories |
| 4 | Open the Scorecard | View batting and bowling statistics |
| 5 | Create a fan account | Access interactive features |
| 6 | Open Predict | Predict runs for an upcoming over |
| 7 | Open Fan Chat | Interact with other cricket fans |
| 8 | Open Ask the Match | Ask questions about match statistics |
| 9 | Reconnect after a network interruption | Recover missed deliveries |

---

## 3. 🛠️ Technologies Used

| Technology | Purpose |
|---|---|
| React | Frontend user interface |
| TypeScript | Type-safe application development |
| Tailwind CSS | Responsive styling |
| Three.js | Interactive 3D cricket visualization |
| Node.js | Backend runtime |
| Express.js | REST API development |
| WebSockets | Real-time communication |
| SQLite | Database storage |
| Google Gemini | AI-assisted features |
| JWT | User authentication |
| Render | Application deployment |

---

## 4. 🏗️ System Architecture

The application consists of four main layers.

- **Frontend** — Displays match information and handles user interactions.
- **Backend** — Processes requests, generates deliveries and manages business logic.
- **Database** — Stores match history, user accounts, predictions and messages.
- **AI Services** — Assist with commentary, match questions and chat moderation.

```mermaid
flowchart TD

    A[Users] --> B[React Frontend]

    B <--> C[Express Backend]
    B <--> D[WebSocket Server]

    C --> E[Match Simulator]
    C --> F[Authentication]
    C --> G[Prediction Engine]
    C --> H[Fan Chat]
    C --> I[AI Services]

    E --> J[Scoring Engine]

    J --> K[(SQLite Database)]
    F --> K
    G --> K
    H --> K
    I --> K

    I <--> L[Google Gemini]

    E --> D
    G --> D
    H --> D
    I --> D
```

The backend maintains a shared match state so that all connected users can follow the same game.

---

## 5. 🏏 How the Match Simulator Works

The match simulator automatically generates cricket deliveries at configurable time intervals.

### Match Details

| Property | Description |
|---|---|
| Match Format | T20 |
| Match ID | demo |
| Team 1 | Mumbai Mavericks |
| Team 2 | Bengaluru Strikers |
| Maximum Overs | 20 per innings |
| Maximum Wickets | 10 per innings |
| Match Lifecycle | Automatically repeating |
| Delivery Interval | Configurable |

### Supported Delivery Outcomes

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

### Match Lifecycle

```mermaid
flowchart TD

    A[Initialize Match] --> B[Generate Delivery]
    B --> C[Calculate Score]
    C --> D[Save Match Data]
    D --> E[Broadcast Live Update]
    E --> F{Innings Complete?}

    F -->|No| B
    F -->|Yes| G{Second Innings Complete?}

    G -->|No| H[Start Second Innings]
    H --> B

    G -->|Yes| I[Calculate Match Result]
    I --> J[Start New Match Cycle]
    J --> B
```

When the first innings finishes, the second team receives a target. The match ends when the chasing team reaches the target, loses all wickets or completes its allotted overs.

A new match cycle then starts automatically.

**Source Code:** [Match Simulator](server/sim.ts)

---

## 6. 📊 How Cricket Scoring Works

The scoring engine applies cricket rules to each generated delivery.

It maintains:

- Total runs and wickets
- Legal deliveries and overs
- Batter statistics
- Bowler statistics
- Partnerships
- Extras
- Strike rotation
- Current and required run rates

### Example of One Over

Assume the batting team starts at 30/1 after 3 overs.

| Delivery | Outcome | Score | Overs |
|---|---|---|---|
| 1 | Single | 31/1 | 3.1 |
| 2 | Four | 35/1 | 3.2 |
| 3 | Wide | 36/1 | 3.2 |
| 4 | Dot ball | 36/1 | 3.3 |
| 5 | Two runs | 38/1 | 3.4 |
| 6 | Wicket | 38/2 | 3.5 |
| 7 | Six | 44/2 | 4.0 |

### Final Result

- Total runs scored in the over — 14
- Legal deliveries — 6
- Total deliveries generated — 7
- Wickets fallen — 1

The wide contributes an additional run without increasing the legal-ball count.

### Important Calculations

**Current Run Rate**

```text
CRR = (Total Runs × 6) / Legal Balls
```

**Required Run Rate**

```text
RRR = (Runs Required × 6) / Remaining Legal Balls
```

**Batting Strike Rate**

```text
Strike Rate = (Runs / Balls Faced) × 100
```

**Bowling Economy**

```text
Economy = (Runs Conceded × 6) / Legal Balls Bowled
```

**Source Code:** [Cricket Scoring Engine](src/shared/scoring.ts)

---

## 7. ⚡ How Real-Time Updates Work

Krikbuzz uses WebSockets to deliver match updates without requiring users to refresh the page.

### Delivery Processing

```mermaid
flowchart LR

    A[Generate Ball] --> B[Update Score]
    B --> C[Save to Database]
    C --> D[WebSocket Broadcast]
    D --> E[Update User Interface]
```

Each generated delivery receives a unique sequence number called `seq`.

This number helps the application maintain delivery order and recover missed updates.

### What Happens When the Internet Disconnects?

Consider the following example.

| Event | Sequence Number |
|---|---|
| Last received delivery | 50 |
| Internet disconnects | 50 |
| Server continues generating deliveries | 51–57 |
| User reconnects | 57 |
| Missed deliveries recovered | 51–57 |
| Next live delivery | 58 |

The frontend reconnects using the last received sequence number.

```text
/ws?matchId=demo&since=50
```

The backend retrieves the missing deliveries from SQLite and sends them in the correct order.

### Live Reconnection Test

A reconnection test was performed on the deployed application.

| Metric | Observed Result |
|---|---|
| Last received delivery | 221 |
| Disconnection duration | 6 seconds |
| Recovered deliveries | 222, 223, 224 |
| Missing deliveries | 0 |
| Duplicate deliveries | 0 |
| Test result | ✅ Passed |

**Source Code**

- [WebSocket Server](server/hub.ts)
- [Frontend WebSocket Hook](src/hooks/useMatchSocket.ts)

---

## 8. 🔐 Authentication and User Roles

The application supports two authenticated user roles.

| Feature | Fan | Admin |
|---|:---:|:---:|
| View live match | ✅ | ✅ |
| View scorecard | ✅ | ✅ |
| Ask match questions | ✅ | ✅ |
| Participate in predictions | ✅ | ✅ |
| Send chat messages | ✅ | ✅ |
| View leaderboard | ✅ | ✅ |
| Control match simulator | ❌ | ✅ |
| Generate custom deliveries | ❌ | ✅ |
| Manage simulation speed | ❌ | ✅ |
| View registered users | ❌ | ✅ |

### Authentication Process

1. The user registers with an email and password.
2. The password is securely hashed using scrypt.
3. User information is stored in SQLite.
4. The user logs in with their credentials.
5. The server generates a JWT authentication token.
6. The token is verified before accessing protected features.
7. The server checks the user's role before allowing administrative actions.

Visitors can watch the public match without creating an account.

**Source Code:** [Authentication Service](server/auth.ts)

---

## 9. 🔮 How Predictions Work

Users predict the number of runs that will be scored in an upcoming over.

### Prediction Options

| Category | Runs |
|---|---|
| Low | 0–5 |
| Medium | 6–10 |
| High | 11+ |

### Scoring System

| Result | Points |
|---|---:|
| Exact prediction | +10 |
| Adjacent prediction | +3 |
| Incorrect distant prediction | 0 |

### Example

Assume the actual over produces 8 runs.

| User | Prediction | Actual Runs | Points |
|---|---|---:|---:|
| User A | 6–10 | 8 | 10 |
| User B | 0–5 | 8 | 3 |
| User C | 11+ | 8 | 3 |

### Prediction Rules

- Each user can submit one prediction per over.
- Predictions are accepted only for the open over.
- Duplicate submissions are rejected.
- Predictions are evaluated automatically after the over finishes.
- Leaderboard rankings are updated through WebSockets.

The database uses a composite primary key to prevent duplicate predictions.

**Source Code:** [Prediction and Database Logic](server/db.ts)

---

## 10. 🤖 How Artificial Intelligence Works

Krikbuzz integrates Google Gemini to support multiple cricket-related features.

| AI Feature | Purpose |
|---|---|
| AI Commentary | Generate contextual cricket commentary |
| Ask the Match | Understand match-related questions |
| Chat Moderation | Detect inappropriate messages |
| Innings Summary | Generate readable match highlights |
| Match Recap | Summarize recent match events |
| Prediction Coach | Provide prediction-related insights |

### AI Commentary

When a delivery occurs, the scoreboard updates immediately.

An initial commentary line is generated using built-in templates. Important events such as fours, sixes and wickets can receive enhanced Gemini commentary.

If the AI service is unavailable, the application continues operating using fallback commentary.

### Ask the Match

Users can ask natural-language questions about the current match.

```mermaid
flowchart TD

    A[User Question] --> B[Identify Question Intent]
    B --> C{Supported Question?}

    C -->|Yes| D[Retrieve Match Statistics]
    D --> E[Calculate Required Information]
    E --> F[Display Answer]

    C -->|No| G[Return Refusal]
```

### Example Questions

| Question | Expected Behaviour |
|---|---|
| What is the current score? | Retrieve the latest score |
| Who is the top scorer? | Identify the highest-scoring batter |
| What is the current run rate? | Calculate the current scoring rate |
| What is the required run rate? | Calculate the required rate during a chase |
| Who will win the match? | Refuse to present a future outcome as a fact |

### How the Application Reduces AI Hallucinations

- Match statistics are retrieved from stored data.
- Numerical calculations are performed by application code.
- AI assists with identifying question intent.
- Supported questions return relevant match information.
- Unsupported questions can receive a refusal.
- Commentary uses fallback templates when required.

**Source Code:** [AI Integration](server/ai.ts)

---

## 11. 💬 How Fan Chat Works

Authenticated users can communicate in real time while watching the match.

### Chat Processing

1. The user sends a message.
2. The server verifies the authentication token.
3. The rate limiter checks recent message activity.
4. The message is validated.
5. Local moderation and optional AI checks are performed.
6. Approved messages are stored in SQLite.
7. WebSockets broadcast the message to connected viewers.

### Chat Restrictions

| Rule | Limit |
|---|---|
| Maximum messages | 5 per 10 seconds |
| Maximum message length | 280 characters |
| Authentication | Required |
| Blocked message response | HTTP 422 |
| Rate limit response | HTTP 429 |

**Source Code:** [Chat and API Routes](server.ts)

---

## 12. 🎮 Interactive 3D Cricket Stadium

The application uses Three.js to create an interactive three-dimensional cricket experience.

### Available Features

- 3D cricket stadium.
- Simulated ball movement.
- Interactive camera controls.
- Broadcast camera view.
- Bowler-end camera view.
- Stadium orbit.
- Ball trajectory trails.
- Previous delivery replay.
- Boundary celebrations.

### How It Works

The frontend receives delivery information through WebSockets.

Three.js uses the delivery outcome and sequence number to calculate a visual trajectory and display the corresponding animation.

The trajectories represent simulated cricket events rather than measured real-world ball tracking.

**Source Code:** [3D Stadium Component](src/components/Stadium3D.tsx)

---

## 13. 🗄️ How Data Is Stored

The application uses SQLite as its database.

| Table | Information Stored |
|---|---|
| `users` | User accounts and roles |
| `matches` | Current match state |
| `balls` | Individual deliveries and score history |
| `predictions` | User predictions and awarded points |
| `chat_messages` | Approved chat messages |
| `innings_summaries` | Completed innings highlights |
| `ai_cache` | Cached AI responses |
| `admin_config` | Administrative configuration |

### Why Database Transactions Are Used

When an over finishes, the application must save the final delivery, update the match score and calculate prediction points.

These operations are grouped into a database transaction.

If an operation fails before completion, the transaction can roll back to prevent partially saved results.

This helps maintain consistency between the scoreboard, delivery history and leaderboard.

**Source Code:** [Database Service](server/db.ts)

---

## 14. 📱 Additional Features

| Feature | Description |
|---|---|
| Dark and Light Mode | Personalized viewing experience |
| Voice Questions | Ask questions using speech recognition |
| Text-to-Speech | Listen to commentary and answers |
| Offline Scorecard | View the latest saved match snapshot |
| Multilingual Commentary | English, Hindi and Hinglish |
| Low-Data Mode | Reduce WebSocket payload size |
| Wicket Notifications | Receive browser alerts for wickets |
| Match Highlights | Review important match events |
| Win Probability | View a statistical match estimate |
| Admin Dashboard | Monitor and control the simulation |

Some features depend on browser compatibility, network availability and user permissions.

---

## 15. 🧪 Testing and Performance

### Scoring Unit Tests

```bash
npm run test:unit
```

The unit tests cover:

- Run rate calculations.
- Legal ball counting.
- Wides and no-balls.
- Free-hit restrictions.
- Strike rotation.
- Prediction scoring.
- Over completion.
- Win probability boundaries.

### Production Build

```bash
npm run build
```

### WebSocket Load Testing

```bash
node load/fanout.js ws://localhost:3000 30000
```

This script creates 50 simultaneous WebSocket connections and measures delivery delays, missing messages and duplicate messages.

### Observed Test Results

| Test | Result |
|---|---|
| Production build | ✅ Passed |
| Scoring unit tests | ✅ Passed |
| Live server health | ✅ Passed |
| Match simulator | ✅ Working |
| Live scoreboard updates | ✅ Working |
| WebSocket reconnection | ✅ Passed |
| Historical scorecard API | ✅ Working |
| Leaderboard API | ✅ Working |
| Match questions | 🟡 Partial coverage |
| Hosted 50-user performance | 🔵 Requires verification |

### Performance Improvements

- Asynchronous AI processing.
- Database transactions.
- WebSocket-based communication.
- Sequence-based delivery recovery.
- SQLite Write-Ahead Logging.
- Lazy loading of 3D components.
- AI response caching.
- Reduced payloads through low-data mode.

---

## 16. 💡 Important Engineering Decisions

### Why WebSockets instead of continuous API polling?

WebSockets allow the server to send new deliveries immediately through an existing connection.

This reduces repeated HTTP requests and supports live match updates.

### Why SQLite?

SQLite provides a lightweight database with transaction support and requires minimal infrastructure.

It is suitable for the current single-server architecture.

### Why generate commentary asynchronously?

External AI services can introduce delays.

The application updates the score first and processes enhanced commentary separately so that AI response time does not interrupt the match.

### How are duplicate predictions prevented?

The database uses a unique combination of user ID, match ID, match cycle, innings and over number.

This prevents multiple predictions by the same user for the same over.

### How are missed deliveries recovered?

The browser stores the latest received sequence number.

After reconnection, the server retrieves subsequent deliveries from the database and sends them in order.

### How can the application support more users?

Future improvements would include:

- Redis Pub/Sub for communication between servers.
- Multiple WebSocket server instances.
- A dedicated match simulator.
- PostgreSQL for shared data storage.
- Load balancing.
- Distributed rate limiting.

---

## 17. 💻 How to Run the Project Locally

### Step 1 — Clone the Repository

```bash
git clone https://github.com/thanyaramesh09/Krikbuzz-Live-AI.git
```

### Step 2 — Open the Project Directory

```bash
cd Krikbuzz-Live-AI
```

### Step 3 — Install Dependencies

```bash
npm ci
```

### Step 4 — Configure Environment Variables

Create a `.env` file and configure the required settings.

Refer to the [README Configuration Guide](README.md) for detailed instructions.

### Step 5 — Start the Application

```bash
npm run dev
```

### Step 6 — Open in Browser

```text
http://localhost:3000
```

The frontend, backend, database and match simulator operate through the same application server.

---

## 18. 📂 Important Source Files

| File | Responsibility |
|---|---|
| [server.ts](server.ts) | Main server and REST APIs |
| [server/sim.ts](server/sim.ts) | Match simulation |
| [server/db.ts](server/db.ts) | Database operations |
| [server/hub.ts](server/hub.ts) | Real-time WebSocket communication |
| [server/auth.ts](server/auth.ts) | Authentication and authorization |
| [server/ai.ts](server/ai.ts) | AI-powered features |
| [src/shared/scoring.ts](src/shared/scoring.ts) | Cricket scoring rules |
| [src/App.tsx](src/App.tsx) | Main frontend application |
| [useMatchSocket.ts](src/hooks/useMatchSocket.ts) | WebSocket connection and recovery |
| [Stadium3D.tsx](src/components/Stadium3D.tsx) | 3D cricket visualization |
| [scoring.test.ts](tests/scoring.test.ts) | Scoring unit tests |
| [fanout.js](load/fanout.js) | WebSocket load testing |

---

## 19. 🔮 Future Improvements

- Multi-server synchronization using Redis.
- Expanded AI question coverage.
- Improved AI moderation.
- Integration with authorized real-world cricket data providers.
- Advanced cricket analytics.
- Background push notifications.
- Persistent cloud database infrastructure.
- Automated integration testing.
- Enhanced 3D player animations.

---

## 20. 📝 Conclusion

Krikbuzz Live AI demonstrates the integration of real-time communication, full-stack development, database management, artificial intelligence and interactive 3D visualization within a single application.

The project focuses on three primary engineering goals.

- **Consistency** — Keeping connected viewers synchronized with the same match.
- **Reliability** — Preserving match history and recovering missed deliveries.
- **Engagement** — Providing predictions, fan chat, AI insights and interactive visualization.

The application demonstrates how these technologies can work together to deliver an interactive digital cricket experience.

---

<div align="center">

### 🏏 Krikbuzz Live AI

**Every Ball. Every Moment. Every Fan.**

Developed by **Thanya Ramesh**

[Live Application](https://krikbuzz-live-ai-k3p4.onrender.com/) · [GitHub](https://github.com/thanyaramesh09) · [Documentation](README.md)

</div>
