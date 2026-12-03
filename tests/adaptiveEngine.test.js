import assert from "node:assert/strict";
import { createAdaptiveState, evaluateAnswer, selectQuestion } from "../js/adaptiveEngine.js";
import { questionBank, questionCounts } from "../js/questions.js";

const question = questionBank.find((item) => item.topic === "JavaScript" && item.difficulty === "Medium");
const incorrectOption = Number(Object.keys(question.misconceptionMap)[0]);

function correctAnswer(state, target = question) {
  return evaluateAnswer(state, target, target.correctAnswer);
}

function incorrectAnswer(state, target = question) {
  const selected = Number(Object.keys(target.misconceptionMap)[0]);
  return evaluateAnswer(state, target, selected);
}

{
  const state = createAdaptiveState("JavaScript");
  assert.equal(state.currentDifficulty, "Medium");
  const first = correctAnswer(state);
  assert.match(first.reason, /one consecutive correct answer is not yet enough/);
  const result = correctAnswer(state);
  assert.equal(result.newDifficulty, "Hard");
  assert.equal(state.consecutiveCorrect, 0);
  console.log("PASS TEST 1: two correct answers raise Medium to Hard.");
}

{
  const state = createAdaptiveState("JavaScript");
  const result = incorrectAnswer(state);
  assert.equal(result.newDifficulty, "Easy");
  assert.match(result.reason, /decreased from Medium to Easy/);
  console.log("PASS TEST 2: one incorrect answer lowers Medium to Easy.");
}

{
  const state = createAdaptiveState("JavaScript");
  state.currentDifficulty = "Easy";
  const result = incorrectAnswer(state);
  assert.equal(result.newDifficulty, "Easy");
  assert.match(result.reason, /minimum difficulty/);
  console.log("PASS TEST 3: incorrect answer at Easy stays Easy.");
}

{
  const state = createAdaptiveState("JavaScript");
  state.currentDifficulty = "Hard";
  correctAnswer(state);
  const result = correctAnswer(state);
  assert.equal(result.newDifficulty, "Hard");
  assert.match(result.reason, /maximum difficulty/);
  console.log("PASS TEST 4: two correct answers at Hard stay Hard.");
}

{
  const state = createAdaptiveState("JavaScript");
  correctAnswer(state);
  assert.equal(state.consecutiveCorrect, 1);
  const result = incorrectAnswer(state);
  assert.equal(state.consecutiveCorrect, 0);
  assert.equal(result.newDifficulty, "Easy");
  console.log("PASS TEST 5: incorrect answer resets a one-answer streak and lowers difficulty.");
}

{
  const state = createAdaptiveState("JavaScript");
  const mediumIds = questionBank.filter((item) => item.topic === state.topic && item.difficulty === "Medium").map((item) => item.id);
  state.answeredQuestionIds.push(...mediumIds);
  const next = selectQuestion(state);
  assert.ok(next);
  assert.equal(next.topic, state.topic);
  assert.notEqual(next.difficulty, state.currentDifficulty);
  assert.ok(!state.answeredQuestionIds.includes(next.id));
  console.log(`PASS TEST 6: exhausted Medium falls back to nearest unanswered ${next.difficulty} without changing topic.`);
}

{
  const state = createAdaptiveState("JavaScript");
  let next = selectQuestion(state);
  assert.ok(next);
  while (next) {
    state.currentQuestion = next;
    correctAnswer(state, next);
    next = selectQuestion(state);
  }
  assert.equal(state.answeredQuestionIds.length, questionCounts.JavaScript);
  assert.equal(state.correctCount, questionCounts.JavaScript);
  assert.equal(state.incorrectCount, 0);
  assert.equal(selectQuestion(state), null);
  console.log("PASS TEST 7: all topic questions exhaust cleanly with actual session results.");
}

assert.equal(incorrectOption in question.misconceptionMap, true);