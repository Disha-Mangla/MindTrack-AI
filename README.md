# MindTrack AI

MindTrack AI is a local-first adaptive quiz platform focused on the ideas behind incorrect answers. It uses HTML, CSS, vanilla JavaScript modules, Chart.js, and browser LocalStorage; there is no backend or account setup.

## Run locally

1. Open this folder in VS Code.
2. Install the **Live Server** extension if it is not already installed.
3. Right-click `index.html` and choose **Open with Live Server**.

The app is static and needs no build or package installation. Chart.js and the two display fonts load from CDNs, so an internet connection is needed for charts and custom fonts. Quiz, adaptation, misconception tracking, and LocalStorage do not use a paid API or backend.

## Features

- 180 authored multiple-choice questions across six topics, with 30 questions per topic and difficulty/concept tags.
- Adaptive practice starts at Medium. Two consecutive correct answers move up one level; an incorrect answer moves down one level and resets the streak. Easy and Hard are the bounds.
- Each incorrect distractor maps to a named misconception ID and explanation. Repeated IDs are grouped per learner and flagged on the second occurrence; correct answers do not change those counts.
- Dashboard, analytics, topic classifications, practice recommendations, and charts derive from the learner's answer history. Topic labels require at least three attempts; otherwise the UI says "Not enough data".
- Strong and support learner simulations use the same question selector, difficulty updates, and misconception tracker as the quiz. The deterministic profiles make repeatable hackathon demos.
- Progress is stored under `mindtrack-ai-progress-v1` in LocalStorage. Use **Reset progress** on the dashboard to clear it after confirmation.
- Learning Analytics is the personalized Learner View: answer totals, six-topic and concept performance, difficulty breakdowns, misconception summary, targeted next practice, and charts are derived from that learner's saved history.
- Use the profile selector in the top bar to switch between Student and Learner 2. Histories and misconception records remain separate in the existing LocalStorage record.
- Concept labels need at least two attempts. Time-series charts are hidden unless at least three timestamped answers span two different dates.

## Demo flow

1. On the dashboard, point out the honest empty state and start a quiz.
2. Answer a question and show its explanation, difficulty decision, and the next question. Try two correct answers in a row to increase difficulty, or miss one to decrease it.
3. Choose an incorrect distractor twice for a reusable misconception ID to see it change from Watch to Repeated pattern.
4. Visit Learning analytics to see topic and concept performance, then start the recommended concept practice.
5. Open Learner simulation and run the comparison. The strong learner trends toward Hard; the support learner trends toward Easy and can surface a repeated ACID-property misconception.
6. Refresh to demonstrate persistence. Reset progress to return to the initial state.

## Regression tests

Run the seven adaptive-state regression scenarios with Node.js:

```sh
node --experimental-default-type=module ./tests/adaptiveEngine.test.js
```

Run the misconception tracker and 180-question integrity scenarios with Node.js:

```sh
node --experimental-default-type=module ./tests/misconceptionTracker.test.js
```

Run the personalized learner-view calculations, recommendations, persistence, and learner-separation scenarios with Node.js:

```sh
node --experimental-default-type=module ./tests/learnerView.test.js
```

## Project structure

```text
index.html
style.css
js/
  app.js
  questions.js
  learnerView.js
  adaptiveEngine.js
  misconceptionTracker.js
  analytics.js
  simulation.js
  storage.js
tests/
  adaptiveEngine.test.js
  learnerView.test.js
  misconceptionTracker.test.js
```