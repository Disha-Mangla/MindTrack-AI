import assert from "node:assert/strict";
import { questionBank, topics, difficulties, questionCounts, topicDifficultyCounts, topicDetails } from "../js/questions.js";
import { createAdaptiveState, selectQuestion, evaluateAnswer } from "../js/adaptiveEngine.js";
import { recordMisconception, misconceptionPractice } from "../js/misconceptionTracker.js";
import { getAnalytics } from "../js/analytics.js";
import { createInitialProgress } from "../js/storage.js";
import { runComparison } from "../js/simulation.js";

const expectedTopics = [
  "JavaScript",
  "DBMS",
  "Computer Networks",
  "Python Programming",
  "Data Structures & Algorithms",
  "Operating Systems",
];

assert.deepEqual(topics, expectedTopics, "All six expected topics must be present.");
assert.equal(topicDetails.length, 6, "Topic metadata must cover all six topics.");
assert.equal(questionBank.length, 180, "Question bank must contain 180 questions.");

const seenIds = new Set();
const seenPrompts = new Set();
const misconceptionIds = new Set();
let totalMisconceptionMappings = 0;

for (const q of questionBank) {
  assert.ok(q.id && !seenIds.has(q.id), `Duplicate or missing question ID: ${q.id}`);
  seenIds.add(q.id);

  const normalizedPrompt = q.question.trim().toLowerCase();
  assert.ok(normalizedPrompt && !seenPrompts.has(normalizedPrompt), `Duplicate or empty prompt in ${q.id}`);
  seenPrompts.add(normalizedPrompt);

  assert.ok(expectedTopics.includes(q.topic), `Unexpected topic ${q.topic} in ${q.id}`);
  assert.ok(q.concept && q.concept.trim().length > 0, `Missing concept in ${q.id}`);
  assert.ok(difficulties.includes(q.difficulty), `Invalid difficulty ${q.difficulty} in ${q.id}`);
  assert.equal(q.options.length, 4, `Question ${q.id} must have 4 options.`);
  assert.equal(new Set(q.options).size, 4, `Question ${q.id} has duplicate option text.`);
  assert.ok(Number.isInteger(q.correctAnswer) && q.correctAnswer >= 0 && q.correctAnswer < 4, `Invalid correctAnswer in ${q.id}`);
  assert.ok(q.explanation && q.explanation.trim().length > 10, `Missing explanation in ${q.id}`);

  const wrongKeys = Object.keys(q.misconceptionMap).map(Number);
  assert.equal(wrongKeys.length, 3, `Question ${q.id} must map all 3 incorrect options.`);
  const localMisconceptions = new Set();
  for (const idx of wrongKeys) {
    assert.notEqual(idx, q.correctAnswer, `Correct option mapped as misconception in ${q.id}`);
    const entry = q.misconceptionMap[idx];
    assert.ok(entry?.id && entry.description, `Invalid misconception entry in ${q.id} option ${idx}`);
    assert.ok(!localMisconceptions.has(entry.id), `Duplicate misconception ID within ${q.id}: ${entry.id}`);
    localMisconceptions.add(entry.id);
    misconceptionIds.add(entry.id);
    totalMisconceptionMappings += 1;
  }
}

for (const topic of expectedTopics) {
  assert.equal(questionCounts[topic], 30, `${topic} must have 30 questions.`);
  assert.deepEqual(topicDifficultyCounts[topic], { total: 30, Easy: 10, Medium: 10, Hard: 10 }, `${topic} must have 10 Easy, 10 Medium, 10 Hard.`);

  // Verify adaptive session traversal across all 30 questions without repeats
  const state = createAdaptiveState(topic);
  const picked = new Set();
  for (let i = 0; i < 30; i += 1) {
    const next = selectQuestion(state, [], { topic });
    assert.ok(next, `${topic} ran out of questions early at step ${i + 1}`);
    assert.equal(next.topic, topic);
    assert.ok(!picked.has(next.id), `Repeated question ${next.id} in ${topic}`);
    picked.add(next.id);
    const chosenOption = i % 3 === 0 ? (next.correctAnswer + 1) % 4 : next.correctAnswer;
    evaluateAnswer(state, next, chosenOption);
  }
  assert.equal(selectQuestion(state, [], { topic }), null, `${topic} should return null after all 30 questions are answered.`);
}

// Verify analytics empty state & misconception tracking
const progress = createInitialProgress();
const emptyAnalytics = getAnalytics(progress);
assert.equal(emptyAnalytics.topicStats.length, 6);
for (const stat of emptyAnalytics.topicStats) {
  assert.equal(stat.accuracy, null);
  assert.equal(stat.classification, "Insufficient data");
}

const pyQuestion = questionBank.find((q) => q.topic === "Python Programming");
const wrongIdx = Object.keys(pyQuestion.misconceptionMap).map(Number)[0];
const eval1 = evaluateAnswer(progress, pyQuestion, wrongIdx);
recordMisconception(progress, pyQuestion, wrongIdx, eval1);
progress.history.push(eval1);
const eval2 = evaluateAnswer(progress, pyQuestion, wrongIdx);
recordMisconception(progress, pyQuestion, wrongIdx, eval2);
progress.history.push(eval2);
const tracked = misconceptionPractice(progress, questionBank);
assert.equal(tracked.length, 1);
assert.equal(tracked[0].flagged, true);

const sim = runComparison();
assert.equal(sim.strong.topicStats.length, 6);
assert.equal(sim.support.topicStats.length, 6);

console.log(`PASS: ${questionBank.length} questions, ${topics.length} topics, ${totalMisconceptionMappings} misconception mappings (${misconceptionIds.size} unique IDs).`);
