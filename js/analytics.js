import { getLearnerView } from "./learnerView.js";

export function getAnalytics(progress) {
  const learnerView = getLearnerView(progress);
  const measured = learnerView.topicStats.filter((topic) => topic.attempted > 0);
  const strongestTopic = [...measured].filter((topic) => topic.classification === "Strong").sort((a, b) => b.accuracy - a.accuracy)[0] ?? null;
  const weakestTopic = [...measured].filter((topic) => topic.classification === "Needs improvement").sort((a, b) => a.accuracy - b.accuracy)[0] ?? null;
  const recommendation = learnerView.primaryRecommendation;
  return {
    ...learnerView,
    total: learnerView.totalAttempted,
    conceptStats: learnerView.conceptStats,
    strongestTopic,
    weakestTopic,
    flaggedCount: learnerView.flaggedMisconceptions,
    recommendation: recommendation ? {
      ...recommendation,
      title: recommendation.concept ? `${recommendation.source === "flagged-misconception" ? "Review" : "Practice"} ${recommendation.concept}.` : `Practice ${recommendation.topic}.`,
      text: recommendation.reason,
      question: recommendation.questions[0] ?? null,
    } : null,
  };
}

export function getTopicStatus(topicStat) {
  if (!topicStat || topicStat.attempted === 0 || topicStat.accuracy === null) return "Insufficient data";
  return topicStat.classification;
}