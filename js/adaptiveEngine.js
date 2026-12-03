import { questionBank, difficulties } from "./questions.js";

const level = Object.fromEntries(difficulties.map((difficulty, index) => [difficulty, index + 1]));
const byLevel = difficulties;

export function createAdaptiveState(topic = null) {
  return {
    topic,
    currentDifficulty: "Medium",
    consecutiveCorrect: 0,
    answeredQuestionIds: [],
    currentQuestion: null,
    correctCount: 0,
    incorrectCount: 0,
    adaptationHistory: [],
    history: [],
  };
}

export function selectQuestion(state, sessionIds = [], options = {}) {
  const topic = options.topic ?? state.topic ?? null;
  const answeredIds = new Set([...(state.answeredQuestionIds ?? []), ...sessionIds]);
  let candidates = questionBank.filter((question) => !answeredIds.has(question.id));
  if (Array.isArray(options.questionIds)) {
    const allowedIds = new Set(options.questionIds);
    candidates = candidates.filter((question) => allowedIds.has(question.id));
  }
  if (topic) candidates = candidates.filter((question) => question.topic === topic);
  if (options.concept) {
    const focused = candidates.filter((question) => question.concept === options.concept);
    if (focused.length) candidates = focused;
  }

  const currentDifficulty = state.currentDifficulty ?? state.difficulty ?? "Medium";
  const atLevel = candidates.filter((question) => question.difficulty === currentDifficulty);
  if (atLevel.length) candidates = atLevel;
  else if (candidates.length) {
    const closestDistance = Math.min(...candidates.map((question) => Math.abs(level[question.difficulty] - level[currentDifficulty])));
    candidates = candidates.filter((question) => Math.abs(level[question.difficulty] - level[currentDifficulty]) === closestDistance);
  }
  if (!candidates.length) return null;
  const position = (state.answeredQuestionIds?.length ?? sessionIds.length) % candidates.length;
  return candidates[position];
}

export function evaluateAnswer(state, question, selectedAnswer, { record = true } = {}) {
  const correct = selectedAnswer === question.correctAnswer;
  const previousDifficulty = state.currentDifficulty ?? state.difficulty ?? "Medium";
  let nextDifficulty = previousDifficulty;
  let reason = `Difficulty remains at ${previousDifficulty} because one consecutive correct answer is not yet enough to increase difficulty.`;
  if (correct) {
    state.consecutiveCorrect = (state.consecutiveCorrect ?? 0) + 1;
    if (state.consecutiveCorrect >= 2) {
      if (previousDifficulty === "Hard") {
        reason = "Difficulty remains Hard because you are already at the maximum difficulty level.";
      } else {
        nextDifficulty = byLevel[level[previousDifficulty]];
        reason = `Difficulty increased from ${previousDifficulty} to ${nextDifficulty} because you answered two consecutive questions correctly.`;
      }
      state.consecutiveCorrect = 0;
    }
  } else {
    state.consecutiveCorrect = 0;
    if (previousDifficulty === "Easy") {
      reason = "Difficulty remains Easy because you are already at the minimum difficulty level.";
    } else {
      nextDifficulty = byLevel[level[previousDifficulty] - 2];
      reason = `Difficulty decreased from ${previousDifficulty} to ${nextDifficulty} because your latest answer was incorrect.`;
    }
  }
  state.currentDifficulty = nextDifficulty;
  if ("difficulty" in state) state.difficulty = nextDifficulty;

  const misconception = correct ? null : question.misconceptionMap?.[selectedAnswer] ?? null;
  const result = {
    questionId: question.id,
    topic: question.topic,
    concept: question.concept,
    difficulty: question.difficulty,
    selectedAnswer,
    correct,
    misconceptionId: misconception?.id ?? null,
    timestamp: new Date().toISOString(),
    difficultyBefore: previousDifficulty,
    difficultyAfter: nextDifficulty,
    previousDifficulty,
    newDifficulty: nextDifficulty,
    decision: reason,
    reason,
  };
  if (record) {
    state.history?.push(result);
    if (!state.answeredQuestionIds) state.answeredQuestionIds = [];
    if (!state.answeredQuestionIds.includes(question.id)) state.answeredQuestionIds.push(question.id);
    if (correct) state.correctCount = (state.correctCount ?? 0) + 1;
    else state.incorrectCount = (state.incorrectCount ?? 0) + 1;
    if (!state.adaptationHistory) state.adaptationHistory = [];
    state.adaptationHistory.push({
      questionId: question.id,
      previousDifficulty,
      newDifficulty: nextDifficulty,
      correct,
      reason,
    });
  }
  return { ...result, explanation: question.explanation, misconception };
}