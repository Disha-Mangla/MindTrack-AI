import assert from "node:assert/strict";
import { createAdaptiveState, evaluateAnswer, selectQuestion } from "../js/adaptiveEngine.js";
import { questionBank, topics } from "../js/questions.js";
import { createSimulationResultsState, resetSimulationResultsState, runComparison, runStrongSimulation, runWeakSimulation } from "../js/simulation.js";
import { createInitialProgress, loadProgress, saveProgress, switchLearner } from "../js/storage.js";

function installStorage(initialValue = null) {
  const values = new Map(initialValue ? [["mindtrack-ai-progress-v1", JSON.stringify(initialValue)]] : []);
  globalThis.localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
  return values;
}

{
  const results = runComparison({ questions: 15 });
  assert.equal(results.strong.attempted, 15);
  assert.equal(results.support.attempted, 15);
  console.log("PASS TEST 1: both deterministic simulations complete the configured question limit.");
}

{
  const { strong, support } = runComparison({ questions: 15 });
  assert.notDeepEqual(strong.path.map((step) => step.correct), support.path.map((step) => step.correct));
  assert.notDeepEqual(strong.path.map((step) => step.questionId), support.path.map((step) => step.questionId));
  console.log("PASS TEST 2: answer patterns and selected question paths differ.");
}

{
  const { strong, support } = runComparison({ questions: 15 });
  assert.notEqual(strong.accuracy, support.accuracy);
  assert.notDeepEqual(strong.path.map((step) => step.newDifficulty), support.path.map((step) => step.newDifficulty));
  assert.equal(strong.difficulty, "Hard");
  assert.equal(support.difficulty, "Easy");
  console.log("PASS TEST 3: distinct answer patterns produce distinct accuracy and difficulty journeys.");
}

{
  const topic = "Computer Networks";
  const state = createAdaptiveState(topic);
  const expectedPath = [];
  const actual = runStrongSimulation({ topic, questions: 12 });
  const answerByQuestion = new Map(actual.path.map((step) => [step.questionId, step.selectedAnswer]));
  while (expectedPath.length < actual.attempted) {
    const question = selectQuestion(state, [], { topic });
    assert.ok(question);
    const selected = answerByQuestion.get(question.id);
    assert.notEqual(selected, undefined);
    const outcome = evaluateAnswer(state, question, selected);
    expectedPath.push({ questionId: question.id, previousDifficulty: outcome.previousDifficulty, newDifficulty: outcome.newDifficulty, decision: outcome.decision });
  }
  assert.deepEqual(actual.path.map((step) => ({ questionId: step.questionId, previousDifficulty: step.previousDifficulty, newDifficulty: step.newDifficulty, decision: step.decision })), expectedPath);
  console.log("PASS TEST 4: simulation path and difficulty decisions match the shared adaptive engine.");
}

{
  const weak = runWeakSimulation({ topic: "JavaScript", questions: 15 });
  assert.ok(weak.flagged.length > 0);
  for (const step of weak.path.filter((item) => !item.correct)) {
    if (step.misconceptionId) {
      const question = questionBank.find((item) => item.id === step.questionId);
      assert.equal(question.misconceptionMap[step.selectedAnswer].id, step.misconceptionId);
      assert.ok(step.misconceptionName);
      assert.ok(Number.isInteger(step.misconceptionOccurrenceCount));
    }
  }
  assert.ok(weak.flagged.every((record) => record.isFlagged && record.occurrenceCount >= 2));
  console.log("PASS TEST 5: only mapped misconception IDs are recorded and the existing repeat threshold flags them.");
}

{
  installStorage();
  const progress = createInitialProgress();
  progress.history.push({ answerId: "real-answer", questionId: "JS001", topic: "JavaScript", concept: "Data types", correct: true });
  progress.answeredQuestionIds.push("JS001");
  saveProgress(progress);
  const before = localStorage.getItem("mindtrack-ai-progress-v1");
  runComparison({ questions: 15 });
  assert.equal(localStorage.getItem("mindtrack-ai-progress-v1"), before);
  assert.equal(loadProgress().history.length, 1);
  console.log("PASS TEST 6: simulation does not write into or change the real learner history.");
}

{
  const values = installStorage();
  const progress = createInitialProgress();
  progress.history.push({ answerId: "student-a", questionId: "JS001", topic: "JavaScript", correct: true });
  saveProgress(progress);
  switchLearner(progress, "student-2");
  progress.history.push({ answerId: "student-b", questionId: "DB001", topic: "DBMS", correct: false });
  saveProgress(progress);
  const storedBefore = values.get("mindtrack-ai-progress-v1");
  runStrongSimulation({ topic: "DBMS", questions: 5 });
  assert.equal(values.get("mindtrack-ai-progress-v1"), storedBefore);
  const restored = loadProgress();
  assert.equal(restored.learnerId, "student-2");
  assert.equal(restored.history.length, 1);
  assert.equal(restored.history[0].answerId, "student-b");
  console.log("PASS TEST 7: running simulation does not overwrite the active learner's stored data.");
}

{
  const values = installStorage();
  const progress = createInitialProgress();
  progress.history.push({ answerId: "real-before-reset", topic: "DBMS", correct: true });
  saveProgress(progress);
  runComparison({ topic: "DBMS", questions: 5 });
  const simulatedResults = runComparison({ topic: "DBMS", questions: 5 });
  assert.ok(simulatedResults.strong.attempted > 0 && simulatedResults.support.attempted > 0);
  const state = createSimulationResultsState();
  state.topic = "DBMS";
  state.strong = simulatedResults.strong;
  state.support = simulatedResults.support;
  const reset = resetSimulationResultsState();
  assert.equal(reset.strong, null);
  assert.equal(reset.support, null);
  assert.equal(reset.topic, null);
  assert.equal(loadProgress().history[0].answerId, "real-before-reset");
  assert.ok(values.has("mindtrack-ai-progress-v1"));
  console.log("PASS TEST 8: simulation reruns/reset do not delete real saved progress.");
}

{
  const values = installStorage();
  const progress = createInitialProgress();
  progress.history.push({ answerId: "student-one", topic: "JavaScript", correct: true });
  saveProgress(progress);
  switchLearner(progress, "student-2");
  progress.history.push({ answerId: "student-two", topic: "Operating Systems", correct: false });
  saveProgress(progress);
  const strongResult = runStrongSimulation({ topic: "Python Programming", questions: 5 });
  const weakResult = runWeakSimulation({ topic: "DBMS", questions: 5 });
  assert.equal(strongResult.topicStats[0].topic, "Python Programming");
  assert.equal(weakResult.topicStats[0].topic, "DBMS");
  assert.equal(loadProgress().learnerId, "student-2");
  assert.equal(values.has("mindtrack-ai-progress-v1"), true);
  console.log("PASS TEST 9: learner switching has no effect on separate simulation results.");
}

{
  const first = runComparison({ topic: "DBMS", questions: 10 });
  const second = runComparison({ topic: "DBMS", questions: 10 });
  for (const key of ["strong", "support"]) {
    assert.deepEqual(first[key].path.map((step) => [step.questionId, step.selectedAnswer, step.correct]), second[key].path.map((step) => [step.questionId, step.selectedAnswer, step.correct]));
  }
  console.log("PASS TEST 10: repeated runs are deterministic for the same topic and question limit.");
}

{
  const { strong, support } = runComparison({ questions: 30 });
  for (const result of [strong, support]) {
    assert.equal(new Set(result.path.map((step) => step.questionId)).size, result.path.length);
    assert.ok(result.path.every((step) => topics.includes(step.topic)));
  }
  console.log("PASS TEST 11: simulations do not repeat question IDs and stay within the 180-question bank.");
}

{
  const { strong, support } = runComparison({ questions: 15 });
  assert.deepEqual(strong.topicStats.map((item) => item.topic), topics);
  assert.deepEqual(support.topicStats.map((item) => item.topic), topics);
  assert.notEqual(strong.history, support.history);
  assert.notEqual(strong.misconceptions, support.misconceptions);
  console.log("PASS TEST 12: all-topic reports cover the six bank topics and keep learner run state independent.");
}
