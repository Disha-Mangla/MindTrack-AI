# MindTrack AI

MindTrack AI is a local-first adaptive quiz platform focused on the ideas behind incorrect answers. It uses HTML, CSS, vanilla JavaScript modules, Chart.js, and browser LocalStorage; there is no backend or account setup.

## Run locally

1. Open this folder in VS Code.
2. Install the **Live Server** extension if it is not already installed.
3. Right-click `index.html` and choose **Open with Live Server**.

The app is static and needs no build or package installation. Chart.js and the two display fonts load from CDNs, so an internet connection is needed for charts and custom fonts. Quiz, adaptation, misconception tracking, and LocalStorage do not use a paid API or backend.

## Features
- Learner Simulation runs deterministic strong and weak profiles through the shared adaptive engine. Topic and question count are selectable; simulation results remain in memory and never enter saved learner histories.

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

Run the deterministic two-learner simulation, adaptive-engine parity, misconception, and isolation scenarios with Node.js:

```sh
node --experimental-default-type=module ./tests/simulation.test.js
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
  simulation.test.js
```