# MindTrack AI

**MindTrack AI** is a local-first adaptive learning and misconception-tracking web application built with **HTML, CSS (Claymorphism UI + Dark Mode), vanilla JavaScript ES Modules, Chart.js, and browser `localStorage`**. It requires no backend, database server, or build step.

Instead of only grading answers as right or wrong, MindTrack AI diagnoses *why* a learner missed a question, tracks repeated conceptual misconceptions, adapts question difficulty in real time, and visualizes daily study habits with a 6-month consistency heatmap.

---

## Features
<<<<<<< HEAD
- Learner Simulation runs deterministic strong and weak profiles through the shared adaptive engine. Topic and question count are selectable; simulation results remain in memory and never enter saved learner histories.
=======

### 1. Expanded Question Bank (180 Questions · 6 Topics)
- **6 Core CS Topics** (30 unique questions each = **180 total**):
  - **JavaScript** (`JS001`–`JS030`) — Data types, scope, hoisting, closures, prototypes, promises, async/await, event loop, ES modules.
  - **DBMS** (`DB001`–`DB030`) — Keys, constraints, SQL clauses, joins, normalization (1NF–BCNF), indexing, ACID transactions, isolation levels, WAL.
  - **Computer Networks** (`CN001`–`CN030`) — OSI & TCP/IP models, IPv4/CIDR subnetting, ARP, DHCP, NAT, DNS, HTTP, TCP/UDP, routing, TLS, STP.
  - **Python Programming** (`PY001`–`PY030`) — Mutability, slicing, comprehensions, LEGB/closures, OOP & MRO, generators, decorators, context managers, GIL.
  - **Data Structures & Algorithms** (`DSA001`–`DSA030`) — Arrays, linked lists, stacks, queues, heaps, tries, trees, graphs, sorting, DP, amortized & Big-O analysis.
  - **Operating Systems** (`OS001`–`OS030`) — Processes & threads, CPU scheduling, context switching, virtual memory, paging, TLB, deadlocks, synchronization, file systems.
- **Balanced Difficulty Distribution**: Every topic contains **10 Easy**, **10 Medium**, and **10 Hard** questions.
- **Interactive Topic Selector**: Displays all 6 topics as Claymorphism cards with descriptions, total question counts, Easy/Medium/Hard breakdowns, and live learner progress.
>>>>>>> 521eeac1812eed50adb4f519997f3e184bd69502

### 2. Adaptive Difficulty Engine
- Sessions start at **Medium** difficulty.
- **2 consecutive correct answers** raise difficulty one level (`Easy → Medium → Hard`).
- **1 incorrect answer** lowers difficulty one level (`Hard → Medium → Easy`) and resets the consecutive-correct streak.
- **No repeats**: Answered questions are never repeated within a session.
- **Nearest-difficulty fallback**: If all questions at the target difficulty in the selected topic are exhausted, the engine selects the nearest unanswered difficulty and explains why.
- **Adaptation log**: Every difficulty decision and its reason are displayed in the UI and recorded in session history.

### 3. Misconception Tracking
- Every incorrect option (`540` total mappings across `180` questions) maps to a named **misconception ID** and explanation.
- Incorrect answers are recorded with their associated **topic** and **concept**.
- Repeated misconceptions are grouped per learner and automatically flagged as **Repeated pattern** once they occur **2 or more times**, with one-click **Practice this concept** links.

### 4. Learning Consistency & Streak Tracker
- **6-Month Heatmap Calendar**: GitHub/LeetCode-style Monday–Sunday weekly grid rendered on the Dashboard below *Learning activity* and above *A good next step*.
- **4 Activity Intensity Levels**:
  - `0` attempts: No activity
  - `1–2` attempts: Light
  - `3–5` attempts: Moderate
  - `6+` attempts: High
- **Streak Statistics**: Calculates **Current streak** (maintains streak if active today or yesterday), **Longest streak**, and **Active days** in the displayed 6-month window from real `progress.history` timestamps.
- **Timezone & Deduplication**: Groups attempts by the student's local calendar timezone (`Intl.DateTimeFormat`), ignores future dates, and deduplicates repeated `${timestamp}::${questionId}` entries.
- **Interactive Inspection**: Hovering or focusing any date cell shows a tooltip (date, attempts, correct answers, intensity); clicking a cell displays that day's breakdown inline without leaving the dashboard.

### 5. Personalized Learner View, Analytics & Simulation
- **Multi-Learner Profiles**: Use the profile selector in the top bar to switch between **Student** and **Learner 2**; histories and misconception records remain isolated per learner in `localStorage`.
- **Dashboard & Learning Analytics**: Real-time metrics, 6-topic progress bars (`>= 3` attempts unlock topic classification), concept-level performance (`>= 2` attempts), time-series charts (when `>= 3` timestamped answers span two dates), and personalized next-step practice recommendations.
- **Learner Simulation**: Deterministic side-by-side comparison of **Strong student** (`88%` accuracy profile) vs **Needs support** (`30%` accuracy profile with pattern reinforcement) running through the live adaptive engine and misconception tracker.
- **Light & Dark Theme**: Claymorphism lavender light theme and deep-violet dark mode persisted in `localStorage` (`mindtrack-theme`).

---

## Run Locally

Because the app uses native ES Modules (`<script type="module">`), serve the folder over HTTP rather than opening `index.html` via `file://`.

### Option 1: VS Code Live Server
1. Open this folder in VS Code.
2. Install the **Live Server** extension.
3. Right-click `index.html` and select **Open with Live Server**.

### Option 2: Python or Node Static Server
```sh
# Using Python
python -m http.server 8123

# Or using Node.js
npx serve .
```
Then open `http://localhost:8123` in your browser.

> **Note:** Chart.js and Google Fonts (`Plus Jakarta Sans`, `DM Sans`) load from CDNs, so an internet connection is needed for charts and custom fonts. All quiz, adaptation, streak, misconception, and persistence logic runs locally in the browser.

---

## Running Tests

The repository includes Node.js test suites (no external test runner required):

```sh
node --test tests/adaptiveEngine.test.js tests/questionBank.test.js tests/consistency.test.js tests/misconceptionTracker.test.js tests/learnerView.test.js
```

| Test File | Coverage |
| --- | --- |
| `tests/adaptiveEngine.test.js` | Difficulty promotion/demotion rules, streak resets, bounds (`Easy`/`Hard`), nearest-difficulty fallback, and full-topic exhaustion. |
| `tests/questionBank.test.js` | Integrity of all 180 questions, uniqueness of IDs/prompts, 10/10/10 Easy/Medium/Hard per topic, 540 misconception mappings, adaptive traversal across all 6 topics, analytics empty states, misconception flagging, and 6-topic simulation. |
| `tests/consistency.test.js` | Activity intensity thresholds, empty state, current/longest streak rules, yesterday continuity, duplicate attempt deduplication, future-date exclusion, and timezone boundary handling. |
| `tests/misconceptionTracker.test.js` | Misconception grouping, repeated-error flagging, learner isolation, duplicate-event protection, and legacy aggregate migration. |
| `tests/learnerView.test.js` | Personalized learner-view calculations, topic/concept thresholds, recommendations, LocalStorage round-trips, and learner separation. |

---

<<<<<<< HEAD
Run the personalized learner-view calculations, recommendations, persistence, and learner-separation scenarios with Node.js:

```sh
node --experimental-default-type=module ./tests/learnerView.test.js
```

Run the deterministic two-learner simulation, adaptive-engine parity, misconception, and isolation scenarios with Node.js:

```sh
node --experimental-default-type=module ./tests/simulation.test.js
```

## Project structure
=======
## Project Structure
>>>>>>> 521eeac1812eed50adb4f519997f3e184bd69502

```text
index.html                    # App shell, navigation, and all 5 page views
style.css                     # Claymorphism design system, light/dark themes, responsive layouts
README.md                     # Project documentation
js/
  app.js                      # UI rendering, event handling, charts, and session orchestration
  questions.js                # Combines all 6 topic banks + topic metadata & difficulty counts
  questionHelper.js           # Shared question schema builder
  adaptiveEngine.js           # Difficulty state machine, question selector, and answer evaluator
  misconceptionTracker.js     # Misconception recording, grouping, flagging, and targeted practice
  analytics.js                # Topic/concept statistics, classifications, and recommendations
  learnerView.js              # Personalized learner-view metrics, time-series, and recommendations
  consistency.js              # 6-month heatmap builder, intensity levels, and streak calculations
  simulation.js               # Deterministic Strong vs Needs Support learner simulations
  storage.js                  # LocalStorage persistence (mindtrack-ai-progress-v1)
  topics/
    javascript.js             # 30 JavaScript questions (JS001–JS030)
    dbms.js                   # 30 DBMS questions (DB001–DB030)
    networks.js               # 30 Computer Networks questions (CN001–CN030)
    python.js                 # 30 Python Programming questions (PY001–PY030)
    dsa.js                    # 30 Data Structures & Algorithms questions (DSA001–DSA030)
    os.js                     # 30 Operating Systems questions (OS001–OS030)
tests/
<<<<<<< HEAD
  adaptiveEngine.test.js
  learnerView.test.js
  misconceptionTracker.test.js
  simulation.test.js
```
=======
  adaptiveEngine.test.js      # Adaptive difficulty regression tests
  questionBank.test.js        # 180-question bank, analytics, and simulation validation
  consistency.test.js         # Streak & heatmap unit tests
  misconceptionTracker.test.js # Misconception grouping & migration tests
  learnerView.test.js         # Personalized learner view & persistence tests
```

---

## Data Persistence

- **Learner Progress**: Stored in `localStorage` under `mindtrack-ai-progress-v1` (per-learner answer history, answered question IDs, current difficulty, consecutive streak, misconception counts, and adaptation log). Use **Reset progress** in the Dashboard header to clear it after confirmation.
- **Theme Preference**: Stored in `localStorage` under `mindtrack-theme` (`"light"` or `"dark"`).

---

## Suggested Demo Flow

1. **Dashboard**: Observe the honest empty state (or reset progress), then start a practice session.
2. **Take Quiz**: Pick one of the 6 topics from the Claymorphism topic cards, answer questions, and inspect the explanation, misconception note (on wrong answers), and adaptive difficulty feedback.
3. **Misconception Tracker**: Trigger the same misconception ID twice to see it escalate from **Watch** to **Repeated pattern**, then click **Practice this concept**.
4. **Learning Consistency**: Return to the Dashboard to view the updated heatmap cell, hover for daily stats, click a date for inline details, and watch **Current streak** / **Active days** update.
5. **Learning Analytics & Simulation**: Review the 6-topic accuracy chart, switch profiles (`Student` / `Learner 2`), and run the **Strong student vs Needs support** simulation.
>>>>>>> 521eeac1812eed50adb4f519997f3e184bd69502
