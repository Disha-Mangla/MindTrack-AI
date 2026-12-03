import { questionBank, topics, difficulties } from "./questions.js";
import { misconceptionPractice } from "./misconceptionTracker.js";

export const MIN_CONCEPT_ATTEMPTS = 2;

function uniqueAnswers(history = []) {
  const seen = new Set();
  return history.filter((answer, index) => {
    const key = answer.answerId ?? answer.eventId ?? `${answer.timestamp ?? `row-${index}`}:${answer.questionId ?? ""}:${answer.selectedAnswer ?? ""}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function classify(accuracy, attempts, minimumAttempts = 1) {
  if (attempts < minimumAttempts) return "Insufficient data";
  if (accuracy >= 75) return "Strong";
  if (accuracy < 50) return "Needs improvement";
  return "Developing";
}

function newPerformance(topic, concept = null) {
  return {
    topic,
    ...(concept === null ? {} : { concept }),
    attempted: 0,
    correct: 0,
    incorrect: 0,
    accuracy: null,
    classification: "Insufficient data",
    byDifficulty: Object.fromEntries(difficulties.map((difficulty) => [difficulty, { attempted: 0, correct: 0, incorrect: 0, accuracy: null }])),
  };
}

function finishPerformance(item, minimumAttempts = 1) {
  if (item.attempted) item.accuracy = item.correct / item.attempted * 100;
  item.classification = classify(item.accuracy, item.attempted, minimumAttempts);
  for (const performance of Object.values(item.byDifficulty)) {
    if (performance.attempted) performance.accuracy = performance.correct / performance.attempted * 100;
  }
  return item;
}

function buildRecommendation({ source, topic, concept, reason, startDifficulty, records, answeredIds, priority }) {
  const matching = questionBank.filter((question) => question.topic === topic && (!concept || question.concept === concept));
  const unanswered = matching.filter((question) => !answeredIds.has(question.id));
  const atStartingDifficulty = unanswered.filter((question) => question.difficulty === startDifficulty);
  const selectedQuestions = (atStartingDifficulty.length ? atStartingDifficulty : unanswered).slice(0, 5);
  return {
    id: `${source}:${topic}:${concept ?? "all"}`,
    priority,
    source,
    topic,
    concept,
    reason,
    startDifficulty,
    recommendedQuestionCount: selectedQuestions.length,
    questionIds: selectedQuestions.map((question) => question.id),
    questions: selectedQuestions,
    available: selectedQuestions.length > 0,
    unavailableReason: selectedQuestions.length ? null : `All relevant unanswered questions for ${concept ? `${concept} in ` : ""}${topic} have been completed.`,
    misconceptionIds: records.map((record) => record.misconceptionId),
  };
}

export function getLearnerView(progress) {
  const answers = uniqueAnswers(progress.history);
  const topicMap = new Map(topics.map((topic) => [topic, newPerformance(topic)]));
  const conceptMap = new Map();
  for (const question of questionBank) {
    const key = `${question.topic}::${question.concept}`;
    if (!conceptMap.has(key)) conceptMap.set(key, newPerformance(question.topic, question.concept));
  }

  const answerIds = new Set(progress.answeredQuestionIds ?? []);
  for (const answer of answers) {
    const topic = topicMap.get(answer.topic);
    const key = `${answer.topic}::${answer.concept}`;
    const concept = conceptMap.get(key);
    if (!topic || !concept) continue;
    topic.attempted += 1;
    concept.attempted += 1;
    const isCorrect = Boolean(answer.correct);
    topic[isCorrect ? "correct" : "incorrect"] += 1;
    concept[isCorrect ? "correct" : "incorrect"] += 1;
    const difficulty = topic.byDifficulty[answer.difficulty] ? answer.difficulty : "Medium";
    for (const record of [topic, concept]) {
      record.byDifficulty[difficulty].attempted += 1;
      record.byDifficulty[difficulty][isCorrect ? "correct" : "incorrect"] += 1;
    }
    if (answer.questionId) answerIds.add(answer.questionId);
  }

  const topicStats = [...topicMap.values()].map((item) => finishPerformance(item));
  const allConcepts = [...conceptMap.values()].map((item) => finishPerformance(item, MIN_CONCEPT_ATTEMPTS));
  const attemptedConcepts = allConcepts.filter((item) => item.attempted > 0);
  const strongConcepts = attemptedConcepts.filter((item) => item.classification === "Strong").sort((a, b) => b.accuracy - a.accuracy || b.attempted - a.attempted);
  const weakConcepts = attemptedConcepts.filter((item) => item.classification === "Needs improvement").sort((a, b) => a.accuracy - b.accuracy || b.attempted - a.attempted);
  const insufficientConceptCount = allConcepts.filter((item) => item.classification === "Insufficient data").length;
  const correct = answers.filter((answer) => answer.correct).length;
  const incorrect = answers.length - correct;
  const misconceptions = misconceptionPractice(progress, questionBank, progress.learnerId);
  const flaggedMisconceptions = misconceptions.filter((record) => record.isFlagged);

  const recommendations = [];
  for (const record of flaggedMisconceptions) {
    const context = record.contexts[0] ?? { topic: record.topic, concept: record.concept };
    const repeatedCount = record.occurrenceCount;
    recommendations.push(buildRecommendation({
      source: "flagged-misconception",
      topic: context.topic,
      concept: context.concept,
      reason: `Recommended because you have repeated this misconception ${repeatedCount} times: ${record.descriptionVariants?.[0] ?? record.description}`,
      startDifficulty: "Easy",
      records: [record],
      answeredIds: answerIds,
      priority: 1,
    }));
  }
  for (const concept of weakConcepts) {
    recommendations.push(buildRecommendation({
      source: "weak-concept",
      topic: concept.topic,
      concept: concept.concept,
      reason: `Recommended because ${concept.concept} is at ${Math.round(concept.accuracy)}% accuracy across ${concept.attempted} attempts.`,
      startDifficulty: "Easy",
      records: [],
      answeredIds: answerIds,
      priority: 2,
    }));
  }
  for (const topic of topicStats.filter((item) => item.classification === "Needs improvement")) {
    recommendations.push(buildRecommendation({
      source: "weak-topic",
      topic: topic.topic,
      concept: null,
      reason: `Recommended because ${topic.topic} is at ${Math.round(topic.accuracy)}% accuracy across ${topic.attempted} attempts.`,
      startDifficulty: "Easy",
      records: [],
      answeredIds: answerIds,
      priority: 3,
    }));
  }
  for (const topic of topicStats.filter((item) => item.classification === "Developing")) {
    recommendations.push(buildRecommendation({
      source: "developing-topic",
      topic: topic.topic,
      concept: null,
      reason: `Recommended to build consistency: ${topic.topic} is developing at ${Math.round(topic.accuracy)}% accuracy.`,
      startDifficulty: "Medium",
      records: [],
      answeredIds: answerIds,
      priority: 4,
    }));
  }
  const usedRecommendationKeys = new Set();
  const rankedRecommendations = recommendations
    .sort((a, b) => a.priority - b.priority || (a.questionIds.length ? 0 : 1) - (b.questionIds.length ? 0 : 1))
    .filter((recommendation) => {
      const key = `${recommendation.topic}::${recommendation.concept ?? "*"}`;
      if (usedRecommendationKeys.has(key)) return false;
      usedRecommendationKeys.add(key);
      return true;
    });

  const difficultyStats = Object.fromEntries(difficulties.map((difficulty) => {
    const attempted = answers.filter((answer) => answer.difficulty === difficulty);
    const difficultyCorrect = attempted.filter((answer) => answer.correct).length;
    return [difficulty, { difficulty, attempted: attempted.length, correct: difficultyCorrect, incorrect: attempted.length - difficultyCorrect, accuracy: attempted.length ? difficultyCorrect / attempted.length * 100 : null }];
  }));

  const validDatedAnswers = answers.filter((answer) => Number.isFinite(Date.parse(answer.timestamp)));
  const dailyMap = new Map();
  for (const answer of validDatedAnswers) {
    const date = new Date(answer.timestamp).toISOString().slice(0, 10);
    const day = dailyMap.get(date) ?? { date, attempted: 0, correct: 0 };
    day.attempted += 1;
    if (answer.correct) day.correct += 1;
    dailyMap.set(date, day);
  }
  const dailyPerformance = [...dailyMap.values()].sort((a, b) => a.date.localeCompare(b.date)).map((day) => ({ ...day, accuracy: day.correct / day.attempted * 100 }));
  const hasMeaningfulTimeline = dailyPerformance.length >= 2 && validDatedAnswers.length >= 3;
  const adaptationHistory = Array.isArray(progress.adaptationHistory) ? progress.adaptationHistory : [];
  const difficultyChanges = adaptationHistory.filter((item) => (item.previousDifficulty ?? item.difficultyBefore) !== (item.newDifficulty ?? item.difficultyAfter));

  return {
    learnerId: progress.learnerId ?? "student",
    totalAttempted: answers.length,
    correct,
    incorrect,
    accuracy: answers.length ? correct / answers.length * 100 : null,
    totalMisconceptions: misconceptions.length,
    flaggedMisconceptions: flaggedMisconceptions.length,
    mostFrequentMisconception: [...misconceptions].sort((a, b) => b.occurrenceCount - a.occurrenceCount)[0] ?? null,
    currentDifficulty: progress.difficulty ?? "Medium",
    difficultyChanges: difficultyChanges.length,
    recentAdaptations: adaptationHistory.slice(-5).reverse(),
    topicsAttempted: topicStats.filter((item) => item.attempted > 0).length,
    topicStats,
    conceptStats: attemptedConcepts,
    allConceptStats: allConcepts,
    strongConcepts,
    weakConcepts,
    insufficientConceptCount,
    difficultyStats,
    misconceptions,
    recommendations: rankedRecommendations,
    primaryRecommendation: rankedRecommendations[0] ?? null,
    dailyPerformance,
    hasMeaningfulTimeline,
    answers,
  };
}