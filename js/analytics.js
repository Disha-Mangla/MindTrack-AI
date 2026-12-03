import { topics, questionBank } from "./questions.js";
import { misconceptionPractice } from "./misconceptionTracker.js";

export function getAnalytics(progress) {
  const topicStats = Object.fromEntries(topics.map((topic) => [topic, { topic, attempted: 0, correct: 0, accuracy: null, classification: "Not enough data" }]));
  const conceptStats = {};
  for (const answer of progress.history) {
    const topic = topicStats[answer.topic];
    if (topic) {
      topic.attempted += 1;
      if (answer.correct) topic.correct += 1;
    }
    const key = `${answer.topic}::${answer.concept}`;
    const concept = conceptStats[key] ?? { topic: answer.topic, concept: answer.concept, attempted: 0, correct: 0, incorrect: 0, accuracy: null };
    concept.attempted += 1;
    if (answer.correct) concept.correct += 1;
    else concept.incorrect += 1;
    conceptStats[key] = concept;
  }
  Object.values(topicStats).forEach((topic) => {
    if (topic.attempted > 0) topic.accuracy = topic.correct / topic.attempted * 100;
    if (topic.attempted >= 3) {
      topic.classification = topic.accuracy >= 75 ? "Strong" : topic.accuracy < 50 ? "Needs improvement" : "Developing";
    }
  });
  Object.values(conceptStats).forEach((concept) => {
    concept.accuracy = concept.correct / concept.attempted * 100;
  });
  const measured = Object.values(topicStats).filter((topic) => topic.attempted >= 3);
  const strongestTopic = [...measured].sort((a, b) => b.accuracy - a.accuracy)[0] ?? null;
  const weakestTopic = [...measured].sort((a, b) => (a.classification === "Needs improvement" ? -1 : 0) - (b.classification === "Needs improvement" ? -1 : 0) || a.accuracy - b.accuracy)[0] ?? null;
  const correctCount = progress.history.filter((answer) => answer.correct).length;
  const misconceptions = misconceptionPractice(progress, questionBank);
  return {
    total: progress.history.length,
    correct: correctCount,
    accuracy: progress.history.length ? correctCount / progress.history.length * 100 : null,
    topicStats: Object.values(topicStats),
    conceptStats: Object.values(conceptStats).sort((a, b) => a.accuracy - b.accuracy),
    strongestTopic,
    weakestTopic,
    misconceptions,
    flaggedCount: misconceptions.filter((item) => item.flagged).length,
    recommendation: getPracticeRecommendation(progress, Object.values(conceptStats), topicStats),
  };
}

function getPracticeRecommendation(progress, concepts, topicStats) {
  if (!progress.history.length) return null;
  const missed = [...concepts].filter((concept) => concept.incorrect > 0).sort((a, b) => b.incorrect - a.incorrect || a.accuracy - b.accuracy);
  const focus = missed[0] ?? [...concepts].sort((a, b) => a.accuracy - b.accuracy)[0];
  if (!focus) return null;
  const alreadyAnswered = new Set(progress.answeredQuestionIds);
  let candidates = questionBank.filter((question) => question.topic === focus.topic && question.concept === focus.concept && !alreadyAnswered.has(question.id));
  if (!candidates.length) candidates = questionBank.filter((question) => question.topic === focus.topic && !alreadyAnswered.has(question.id));
  if (!candidates.length) candidates = questionBank.filter((question) => question.topic === focus.topic);
  const question = candidates[0] ?? null;
  const weakTopic = topicStats[focus.topic];
  const missedAnswers = focus.incorrect === 1 ? "One missed answer" : `${focus.incorrect} missed answers`;
  return {
    topic: focus.topic,
    concept: focus.concept,
    question,
    title: focus.incorrect ? `Revisit ${focus.concept}.` : `Build on ${focus.concept}.`,
    text: focus.incorrect
      ? `${missedAnswers} about ${focus.concept} ${focus.incorrect === 1 ? "points" : "point"} to a useful review in ${focus.topic}. A targeted question can help clarify the idea.`
      : `Your ${focus.concept} answers are a good place to deepen your understanding in ${focus.topic}.`,
    reason: weakTopic?.classification === "Needs improvement" ? "Needs improvement" : "Personalized practice",
  };
}

export function getTopicStatus(topicStat) {
  if (!topicStat || topicStat.accuracy === null) return "Not enough data";
  return topicStat.classification;
}