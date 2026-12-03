import assert from "node:assert/strict";
import { createInitialProgress, loadProgress, saveProgress } from "../js/storage.js";
import { createAdaptiveState, evaluateAnswer } from "../js/adaptiveEngine.js";
import { getMisconceptionRecords, misconceptionDashboard, misconceptionPractice, recordMisconception } from "../js/misconceptionTracker.js";
import { questionBank, topics } from "../js/questions.js";

function firstMappedOption(question) {
  const selectedAnswer = Number(Object.keys(question.misconceptionMap ?? {})[0]);
  return { selectedAnswer, mapping: question.misconceptionMap?.[selectedAnswer] };
}

function incorrectResult(question, selectedAnswer, timestamp = new Date().toISOString()) {
  const state = createAdaptiveState(question.topic);
  return evaluateAnswer(state, question, selectedAnswer, { record: false, timestamp });
}

function recordWrong(progress, question, selectedAnswer, eventId, learnerId = progress.learnerId) {
  const result = incorrectResult(question, selectedAnswer, `2026-12-03T00:00:${String(Object.keys(progress.misconceptionsByLearner[learnerId]?.processedEvents ?? {}).length).padStart(2, "0")}.000Z`);
  return recordMisconception(progress, question, selectedAnswer, result, { eventId, learnerId });
}

{
  const progress = createInitialProgress();
  const question = questionBank[0];
  const { selectedAnswer, mapping } = firstMappedOption(question);
  const result = recordWrong(progress, question, selectedAnswer, "test-1");
  assert.equal(result.status, "recorded");
  assert.equal(result.record.misconceptionId, mapping.id);
  assert.equal(result.record.description, mapping.description);
  assert.equal(result.record.topic, question.topic);
  assert.equal(result.record.concept, question.concept);
  assert.deepEqual(result.record.affectedQuestionIds, [question.id]);
  assert.equal(result.record.occurrenceCount, 1);
  console.log("PASS TEST 1: incorrect mapped option records the matching misconception and context.");
}

{
  const progress = createInitialProgress();
  const question = questionBank[0];
  const result = recordMisconception(progress, question, question.correctAnswer, { correct: true }, { eventId: "correct-answer" });
  assert.equal(result.status, "correct");
  assert.equal(getMisconceptionRecords(progress).length, 0);
  console.log("PASS TEST 2: correct answer creates no misconception record.");
}

{
  const progress = createInitialProgress();
  const question = questionBank[0];
  const { selectedAnswer, mapping } = firstMappedOption(question);
  const first = recordWrong(progress, question, selectedAnswer, "repeat-1");
  const second = recordWrong(progress, question, selectedAnswer, "repeat-2");
  assert.equal(first.record.occurrenceCount, 1);
  assert.equal(first.record.isFlagged, false);
  assert.equal(second.record.occurrenceCount, 2);
  assert.equal(second.record.isFlagged, true);
  assert.equal(second.newlyFlagged, true);
  assert.equal(getMisconceptionRecords(progress).filter((record) => record.misconceptionId === mapping.id).length, 1);
  console.log("PASS TEST 3: second occurrence flags one grouped misconception record.");
}

{
  const progress = createInitialProgress();
  const question = questionBank[0];
  const { selectedAnswer } = firstMappedOption(question);
  recordWrong(progress, question, selectedAnswer, "third-1");
  recordWrong(progress, question, selectedAnswer, "third-2");
  const third = recordWrong(progress, question, selectedAnswer, "third-3");
  assert.equal(third.record.occurrenceCount, 3);
  assert.equal(third.record.isFlagged, true);
  assert.equal(third.newlyFlagged, false);
  console.log("PASS TEST 4: third occurrence increments count and retains flagged status.");
}

{
  const questionsById = new Map();
  for (const question of questionBank) {
    for (const [index, mapping] of Object.entries(question.misconceptionMap ?? {})) {
      if (questionsById.has(mapping.id)) questionsById.get(mapping.id).push({ question, selectedAnswer: Number(index) });
      else questionsById.set(mapping.id, [{ question, selectedAnswer: Number(index) }]);
    }
  }
  const [misconceptionId, occurrences] = [...questionsById].find(([, items]) => items.length >= 2);
  const progress = createInitialProgress();
  recordWrong(progress, occurrences[0].question, occurrences[0].selectedAnswer, "cross-question-1");
  const result = recordWrong(progress, occurrences[1].question, occurrences[1].selectedAnswer, "cross-question-2");
  assert.equal(result.record.misconceptionId, misconceptionId);
  assert.equal(result.record.occurrenceCount, 2);
  assert.equal(result.record.affectedQuestionIds.length, 2);
  assert.equal(result.record.isFlagged, true);
  console.log("PASS TEST 5: identical misconception ID groups errors across different questions.");
}

{
  const values = new Map();
  globalThis.localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
  const progress = createInitialProgress();
  const question = questionBank[0];
  const { selectedAnswer } = firstMappedOption(question);
  recordWrong(progress, question, selectedAnswer, "persist-1");
  recordWrong(progress, question, selectedAnswer, "persist-2");
  saveProgress(progress);
  const restored = loadProgress();
  const [record] = getMisconceptionRecords(restored);
  assert.equal(record.occurrenceCount, 2);
  assert.equal(record.isFlagged, true);
  assert.equal(Object.keys(restored.misconceptionsByLearner.student.processedEvents).length, 2);
  console.log("PASS TEST 6: LocalStorage round-trip preserves count, flag, and duplicate-event keys.");
}

{
  const values = new Map();
  globalThis.localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
  const progress = createInitialProgress();
  const question = questionBank[0];
  const { selectedAnswer } = firstMappedOption(question);
  recordWrong(progress, question, selectedAnswer, "learner-a-event", "learner-a");
  recordWrong(progress, question, selectedAnswer, "learner-b-event", "learner-b");
  assert.equal(getMisconceptionRecords(progress, "learner-a").length, 1);
  assert.equal(getMisconceptionRecords(progress, "learner-b").length, 1);
  assert.notEqual(progress.misconceptionsByLearner["learner-a"].records, progress.misconceptionsByLearner["learner-b"].records);
  recordWrong(progress, question, selectedAnswer, "learner-a-event-2", "learner-a");
  assert.equal(getMisconceptionRecords(progress, "learner-a")[0].occurrenceCount, 2);
  assert.equal(getMisconceptionRecords(progress, "learner-b")[0].occurrenceCount, 1);
  saveProgress(progress);
  const restored = loadProgress();
  assert.equal(getMisconceptionRecords(restored, "learner-a")[0].occurrenceCount, 2);
  assert.equal(getMisconceptionRecords(restored, "learner-b")[0].occurrenceCount, 1);
  console.log("PASS TEST 7: learner misconception histories are isolated by learner ID.");
}

{
  const progress = createInitialProgress();
  const question = questionBank[0];
  const { selectedAnswer } = firstMappedOption(question);
  const first = recordWrong(progress, question, selectedAnswer, "duplicate-submit");
  const duplicate = recordWrong(progress, question, selectedAnswer, "duplicate-submit");
  assert.equal(first.status, "recorded");
  assert.equal(duplicate.status, "duplicate");
  assert.equal(duplicate.record.occurrenceCount, 1);
  console.log("PASS TEST 8: duplicate event submission does not increment occurrence count.");
}

{
  const progress = createInitialProgress();
  const source = questionBank[0];
  const { selectedAnswer } = firstMappedOption(source);
  const question = { ...source, misconceptionMap: {} };
  const answer = evaluateAnswer(createAdaptiveState(question.topic), question, selectedAnswer);
  const result = recordMisconception(progress, question, selectedAnswer, answer, { eventId: "missing-map" });
  assert.equal(answer.correct, false);
  assert.equal(answer.misconception, null);
  assert.equal(result.status, "missing-mapping");
  assert.equal(getMisconceptionRecords(progress).length, 0);
  console.log("PASS TEST 9: missing map is handled without throwing or assigning a label.");
}

{
  const progress = createInitialProgress();
  for (const topic of topics) {
    const question = questionBank.find((item) => item.topic === topic);
    const { selectedAnswer } = firstMappedOption(question);
    recordWrong(progress, question, selectedAnswer, `topic-${topic}`);
  }
  const dashboard = misconceptionDashboard(progress);
  assert.deepEqual(dashboard.topicBreakdown.map((item) => item.topic), topics);
  assert.equal(dashboard.topicBreakdown.length, 6);
  assert.ok(dashboard.topicBreakdown.every((item) => item.occurrences === 1));
  assert.equal(dashboard.conceptBreakdown.length, 6);
  console.log("PASS TEST 10: dynamic dashboard reports each of the six bank topics and concepts.");
}

{
  const snapshot = questionBank.map((question) => ({ id: question.id, topic: question.topic, concept: question.concept, difficulty: question.difficulty }));
  assert.equal(questionBank.length, 180);
  assert.equal(new Set(questionBank.map((question) => question.id)).size, 180);
  assert.equal(topics.length, 6);
  for (const topic of topics) {
    const topicQuestions = questionBank.filter((question) => question.topic === topic);
    assert.equal(topicQuestions.length, 30, `${topic} retains 30 questions`);
    for (const question of topicQuestions) {
      assert.ok(question.concept);
      assert.ok(["Easy", "Medium", "Hard"].includes(question.difficulty));
      assert.equal(question.options.length, 4);
      for (let index = 0; index < question.options.length; index += 1) {
        if (index === question.correctAnswer) continue;
        assert.ok(question.misconceptionMap?.[index]?.id, `${question.id} option ${index} has an ID`);
        assert.ok(question.misconceptionMap[index].description?.trim(), `${question.id} option ${index} has a description`);
      }
    }
  }
  assert.deepEqual(questionBank.map((question) => ({ id: question.id, topic: question.topic, concept: question.concept, difficulty: question.difficulty })), snapshot);
  console.log("PASS TEST 11: all 180 questions, six 30-question topics, concepts, difficulty tags, and 540 mappings remain intact.");
}

{
  const values = new Map([["mindtrack-ai-progress-v1", JSON.stringify({
    history: [],
    answeredQuestionIds: [],
    difficulty: "Medium",
    misconceptions: {
      LEGACY_PATTERN: { count: 2, description: "Legacy description.", topics: { DBMS: 2 }, concepts: { Transactions: 2 }, lastSeen: "2026-12-02T00:00:00.000Z" },
    },
  })]]);
  globalThis.localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
  const migrated = loadProgress();
  const [record] = getMisconceptionRecords(migrated);
  assert.equal(record.misconceptionId, "LEGACY_PATTERN");
  assert.equal(record.occurrenceCount, 2);
  assert.equal(record.isFlagged, true);
  assert.equal(record.topicCounts.DBMS, 2);
  assert.equal(record.conceptCounts["DBMS::Transactions"], 2);
  console.log("PASS TEST 12: legacy misconception aggregates migrate into learner-scoped flagged records.");
}
