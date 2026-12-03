import assert from "node:assert/strict";
import { getLearnerView } from "../js/learnerView.js";
import { createAdaptiveState, evaluateAnswer } from "../js/adaptiveEngine.js";
import { recordMisconception } from "../js/misconceptionTracker.js";
import { createInitialProgress, loadProgress, saveProgress, switchLearner } from "../js/storage.js";
import { questionBank, topics, difficulties } from "../js/questions.js";

function makeAnswer(question, correct, answerId, timestamp = "2026-12-01T10:00:00.000Z") {
  const selectedAnswer = correct ? question.correctAnswer : Number(Object.keys(question.misconceptionMap)[0]);
  const state = createAdaptiveState(question.topic);
  return { ...evaluateAnswer(state, question, selectedAnswer), answerId, timestamp };
}

function addAnswer(progress, question, correct, answerId, timestamp) {
  const answer = makeAnswer(question, correct, answerId, timestamp);
  progress.history.push(answer);
  if (!progress.answeredQuestionIds.includes(question.id)) progress.answeredQuestionIds.push(question.id);
  return answer;
}

function installLocalStorage() {
  const values = new Map();
  globalThis.localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
  return values;
}

{
  const learner = getLearnerView(createInitialProgress());
  assert.equal(learner.totalAttempted, 0);
  assert.equal(learner.correct, 0);
  assert.equal(learner.incorrect, 0);
  assert.equal(learner.accuracy, null);
  assert.equal(learner.topicStats.length, 6);
  assert.ok(learner.topicStats.every((topic) => topic.classification === "Insufficient data"));
  assert.equal(learner.primaryRecommendation, null);
  assert.equal(learner.hasMeaningfulTimeline, false);
  console.log("PASS TEST 1: empty learner has no fabricated metrics or recommendation.");
}

{
  const progress = createInitialProgress();
  let index = 0;
  for (const topic of topics) {
    const question = questionBank.find((item) => item.topic === topic);
    addAnswer(progress, question, index++ % 2 === 0, `all-topics-${topic}`);
  }
  const learner = getLearnerView(progress);
  assert.equal(learner.topicStats.length, 6);
  assert.ok(learner.topicStats.every((item) => item.attempted === 1));
  console.log("PASS TEST 2: all six dynamic topics appear with real answer counts.");
}

{
  const progress = createInitialProgress();
  const question = questionBank.find((item) => item.topic === "JavaScript");
  addAnswer(progress, question, true, "strong-1");
  addAnswer(progress, question, true, "strong-2");
  addAnswer(progress, question, true, "strong-3");
  const topic = getLearnerView(progress).topicStats.find((item) => item.topic === question.topic);
  assert.equal(topic.accuracy, 100);
  assert.equal(topic.classification, "Strong");
  console.log("PASS TEST 3: topic accuracy at or above 75% is Strong.");
}

{
  const progress = createInitialProgress();
  const question = questionBank.find((item) => item.topic === "DBMS");
  addAnswer(progress, question, false, "weak-1");
  addAnswer(progress, question, false, "weak-2");
  addAnswer(progress, question, true, "weak-3");
  const topic = getLearnerView(progress).topicStats.find((item) => item.topic === question.topic);
  assert.equal(Math.round(topic.accuracy), 33);
  assert.equal(topic.classification, "Needs improvement");
  console.log("PASS TEST 4: topic accuracy below 50% is Needs Improvement.");
}

{
  const learner = getLearnerView(createInitialProgress());
  const untouched = learner.topicStats.find((item) => item.topic === "Operating Systems");
  assert.equal(untouched.attempted, 0);
  assert.equal(untouched.accuracy, null);
  assert.equal(untouched.classification, "Insufficient data");
  console.log("PASS TEST 5: unattempted topic is Insufficient Data, not weak.");
}

{
  const progress = createInitialProgress();
  const question = questionBank.find((item) => item.topic === "Computer Networks");
  const selectedAnswer = Number(Object.keys(question.misconceptionMap)[0]);
  for (let index = 0; index < 2; index += 1) {
    const result = makeAnswer(question, false, `flagged-answer-${index}`);
    recordMisconception(progress, question, selectedAnswer, result, { eventId: `flagged-event-${index}` });
    progress.history.push(result);
  }
  const learner = getLearnerView(progress);
  assert.equal(learner.flaggedMisconceptions, 1);
  assert.equal(learner.recommendations[0].source, "flagged-misconception");
  assert.equal(learner.recommendations[0].startDifficulty, "Easy");
  assert.ok(learner.recommendations[0].reason.includes("repeated"));
  assert.ok(learner.recommendations[0].questionIds.every((id) => !progress.answeredQuestionIds.includes(id)));
  console.log("PASS TEST 6: flagged misconception appears first and drives easier targeted practice.");
}

{
  const progress = createInitialProgress();
  const question = questionBank.find((item) => item.topic === "Python Programming");
  for (let index = 0; index < 2; index += 1) addAnswer(progress, question, false, `practice-${index}`);
  const recommendation = getLearnerView(progress).primaryRecommendation;
  assert.ok(recommendation);
  assert.equal(recommendation.topic, question.topic);
  assert.ok(recommendation.questions.every((item) => item.topic === question.topic && item.concept === question.concept));
  assert.ok(recommendation.questionIds.every((id) => !progress.answeredQuestionIds.includes(id)));
  console.log("PASS TEST 7: recommended practice contains relevant unanswered questions only.");
}

{
  installLocalStorage();
  const progress = createInitialProgress();
  const question = questionBank[0];
  addAnswer(progress, question, true, "persisted-answer");
  saveProgress(progress);
  const restored = loadProgress();
  const learner = getLearnerView(restored);
  assert.equal(learner.totalAttempted, 1);
  assert.equal(learner.correct, 1);
  console.log("PASS TEST 8: learner metrics survive a LocalStorage refresh round-trip.");
}

{
  const progress = createInitialProgress();
  const question = questionBank[0];
  addAnswer(progress, question, true, "chart-before");
  const before = getLearnerView(progress);
  addAnswer(progress, question, false, "chart-after", "2026-12-02T10:00:00.000Z");
  addAnswer(progress, question, true, "chart-after-2", "2026-12-02T12:00:00.000Z");
  const after = getLearnerView(progress);
  assert.equal(before.correct, 1);
  assert.equal(after.totalAttempted, 3);
  assert.equal(after.correct, 2);
  assert.equal(after.incorrect, 1);
  assert.equal(after.hasMeaningfulTimeline, true);
  assert.equal(after.dailyPerformance.length, 2);
  console.log("PASS TEST 9: additional answers update metrics and date-supported chart data.");
}

{
  installLocalStorage();
  let progress = createInitialProgress();
  addAnswer(progress, questionBank.find((item) => item.topic === "JavaScript"), true, "student-one");
  saveProgress(progress);
  progress = switchLearner(progress, "student-2");
  addAnswer(progress, questionBank.find((item) => item.topic === "DBMS"), false, "student-two");
  saveProgress(progress);
  const firstView = getLearnerView(progress);
  assert.equal(firstView.totalAttempted, 1);
  assert.equal(firstView.topicStats.find((item) => item.topic === "DBMS").attempted, 1);
  progress = switchLearner(progress, "student");
  const secondView = getLearnerView(progress);
  assert.equal(secondView.totalAttempted, 1);
  assert.equal(secondView.topicStats.find((item) => item.topic === "JavaScript").attempted, 1);
  assert.equal(secondView.topicStats.find((item) => item.topic === "DBMS").attempted, 0);
  console.log("PASS TEST 10: learner switching keeps histories and dashboard data separate.");
}

{
  const progress = createInitialProgress();
  const question = questionBank.find((item) => item.topic === "Operating Systems");
  const answer = makeAnswer(question, true, "dedupe-id");
  progress.history.push(answer, { ...answer });
  const learner = getLearnerView(progress);
  assert.equal(learner.totalAttempted, 1);
  assert.equal(learner.correct, 1);
  console.log("PASS additional: duplicate answer ID is counted once.");
}

{
  assert.deepEqual(difficulties, ["Easy", "Medium", "Hard"]);
  assert.equal(questionBank.length, 180);
  assert.equal(topics.length, 6);
  console.log("PASS bank contract: 180 questions and all six discovered topics retained.");
}
