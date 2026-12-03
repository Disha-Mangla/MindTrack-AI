import { questionBank, difficulties } from "./questions.js";

const level = Object.fromEntries(difficulties.map((difficulty, index) => [difficulty, index + 1]));
const byLevel = difficulties;

export function selectQuestion(progress, sessionIds = [], options = {}) {
  let candidates = questionBank.filter((question) => !sessionIds.includes(question.id));
  if (options.concept) {
    const focused = candidates.filter((question) => question.concept === options.concept);
    if (focused.length) candidates = focused;
  }
  if (options.topic) {
    const topicCandidates = candidates.filter((question) => question.topic === options.topic);
    if (topicCandidates.length) candidates = topicCandidates;
  }
  const atLevel = candidates.filter((question) => question.difficulty === progress.difficulty);
  if (atLevel.length) candidates = atLevel;
  else {
    candidates.sort((a, b) => Math.abs(level[a.difficulty] - level[progress.difficulty]) - Math.abs(level[b.difficulty] - level[progress.difficulty]));
    const nearest = candidates[0]?.difficulty;
    candidates = candidates.filter((question) => question.difficulty === nearest);
  }
  if (!candidates.length) return null;
  const position = progress.history.length % candidates.length;
  return candidates[position];
}

export function evaluateAnswer(progress, question, selectedAnswer, { record = true } = {}) {
  const correct = selectedAnswer === question.correctAnswer;
  const previousDifficulty = progress.difficulty;
  let decision = "Difficulty stayed at the current level.";
  if (correct) {
    progress.consecutiveCorrect += 1;
    if (progress.consecutiveCorrect >= 2) {
      const next = byLevel[Math.min(level[progress.difficulty], 2)];
      progress.consecutiveCorrect = 0;
      if (next !== progress.difficulty) {
        progress.difficulty = next;
        decision = `Difficulty increased from ${previousDifficulty} to ${next} because you answered two consecutive questions correctly.`;
      } else {
        decision = "Difficulty stayed at Hard because it is already the highest level.";
      }
    } else {
      decision = "Difficulty stayed at the current level. One more consecutive correct answer will raise the challenge.";
    }
  } else {
    progress.consecutiveCorrect = 0;
    const next = byLevel[Math.max(level[progress.difficulty] - 2, 0)];
    if (next !== progress.difficulty) {
      progress.difficulty = next;
      decision = `Difficulty decreased from ${previousDifficulty} to ${next} because your recent answer indicates that this concept needs reinforcement.`;
    } else {
      decision = "Difficulty stayed at Easy to reinforce the foundations before increasing the challenge.";
    }
  }

  const misconception = correct ? null : question.misconceptionMap[selectedAnswer] ?? null;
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
    difficultyAfter: progress.difficulty,
    decision,
  };
  if (record) {
    progress.history.push(result);
    if (!progress.answeredQuestionIds.includes(question.id)) progress.answeredQuestionIds.push(question.id);
    const adaptation = { ...result };
    progress.adaptationHistory.push(adaptation);
    if (progress.adaptationHistory.length > 30) progress.adaptationHistory.shift();
  }
  return { ...result, explanation: question.explanation, misconception };
}