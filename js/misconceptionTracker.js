import { questionBank } from "./questions.js";

const FLAG_THRESHOLD = 2;
let fallbackEventSequence = 0;

function displayName(id) {
  return String(id).replace(/^[A-Z]+_/, "").replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function snapshotRecord(record) {
  return record ? {
    ...record,
    descriptionVariants: [...(record.descriptionVariants ?? [])],
    topicCounts: { ...(record.topicCounts ?? {}) },
    conceptCounts: { ...(record.conceptCounts ?? {}) },
    affectedQuestionIds: [...(record.affectedQuestionIds ?? [])],
  } : null;
}

function getLearnerStore(progress, learnerId = progress.learnerId ?? "student") {
  progress.misconceptionsByLearner ??= {};
  progress.misconceptionsByLearner[learnerId] ??= { records: {}, processedEvents: {} };
  const store = progress.misconceptionsByLearner[learnerId];
  store.records ??= {};
  store.processedEvents ??= {};
  if (learnerId === (progress.learnerId ?? "student")) progress.misconceptions = store.records;
  return store;
}

export function getMisconceptionRecords(progress, learnerId = progress.learnerId ?? "student") {
  return Object.values(getLearnerStore(progress, learnerId).records);
}

export function recordMisconception(progress, question, selectedAnswer, result, { learnerId = progress.learnerId ?? "student", eventId = result?.eventId } = {}) {
  if (result?.correct) return { status: "correct", record: null, newlyFlagged: false };
  const mapped = question?.misconceptionMap?.[selectedAnswer];
  const misconceptionId = mapped?.id ?? mapped?.misconceptionId;
  const description = mapped?.description;
  if (!misconceptionId || typeof description !== "string" || !description.trim()) {
    return { status: "missing-mapping", record: null, newlyFlagged: false };
  }

  const store = getLearnerStore(progress, learnerId);
  const idempotencyKey = eventId ?? `generated:${result?.timestamp ?? "untimed"}:${question.id}:${selectedAnswer}:${++fallbackEventSequence}`;
  if (store.processedEvents[idempotencyKey]) {
    return { status: "duplicate", record: snapshotRecord(store.records[misconceptionId]), newlyFlagged: false };
  }

  const detectedAt = result?.timestamp ?? new Date().toISOString();
  const record = store.records[misconceptionId] ?? {
    id: misconceptionId,
    misconceptionId,
    misconceptionName: mapped.misconceptionName ?? mapped.name ?? displayName(misconceptionId),
    description,
    descriptionVariants: [],
    topic: question.topic,
    concept: question.concept,
    topicCounts: {},
    conceptCounts: {},
    occurrenceCount: 0,
    count: 0,
    affectedQuestionIds: [],
    firstDetectedAt: detectedAt,
    lastDetectedAt: detectedAt,
    isFlagged: false,
  };
  const wasFlagged = record.isFlagged || record.occurrenceCount >= FLAG_THRESHOLD;
  record.occurrenceCount += 1;
  record.count = record.occurrenceCount;
  record.topicCounts[question.topic] = (record.topicCounts[question.topic] ?? 0) + 1;
  const conceptKey = `${question.topic}::${question.concept}`;
  record.conceptCounts[conceptKey] = (record.conceptCounts[conceptKey] ?? 0) + 1;
  if (!record.affectedQuestionIds.includes(question.id)) record.affectedQuestionIds.push(question.id);
  if (!record.descriptionVariants.includes(description)) record.descriptionVariants.push(description);
  record.lastDetectedAt = detectedAt;
  record.isFlagged = wasFlagged || record.occurrenceCount >= FLAG_THRESHOLD;
  store.records[misconceptionId] = record;
  store.processedEvents[idempotencyKey] = true;

  return { status: "recorded", record: snapshotRecord(record), newlyFlagged: !wasFlagged && record.isFlagged };
}

export function misconceptionDashboard(progress, learnerId = progress.learnerId ?? "student") {
  const records = getMisconceptionRecords(progress, learnerId);
  const topicNames = [...new Set(questionBank.map((question) => question.topic))];
  const topicCounts = Object.fromEntries(topicNames.map((topic) => [topic, { topic, occurrences: 0, misconceptionCount: 0, flaggedCount: 0 }]));
  const concepts = {};
  for (const record of records) {
    for (const [topic, occurrences] of Object.entries(record.topicCounts ?? { [record.topic]: record.occurrenceCount })) {
      if (!topicCounts[topic]) topicCounts[topic] = { topic, occurrences: 0, misconceptionCount: 0, flaggedCount: 0 };
      topicCounts[topic].occurrences += occurrences;
      topicCounts[topic].misconceptionCount += 1;
      if (record.isFlagged) topicCounts[topic].flaggedCount += 1;
    }
    for (const [key, occurrences] of Object.entries(record.conceptCounts ?? { [`${record.topic}::${record.concept}`]: record.occurrenceCount })) {
      const [topic, ...conceptParts] = key.split("::");
      const concept = conceptParts.join("::");
      concepts[key] ??= { topic, concept, occurrences: 0, misconceptionIds: new Set(), flaggedCount: 0 };
      concepts[key].occurrences += occurrences;
      concepts[key].misconceptionIds.add(record.misconceptionId);
      if (record.isFlagged) concepts[key].flaggedCount += 1;
    }
  }
  return {
    records,
    totalMisconceptions: records.length,
    flaggedMisconceptions: records.filter((record) => record.isFlagged).length,
    totalOccurrences: records.reduce((sum, record) => sum + record.occurrenceCount, 0),
    topicBreakdown: Object.values(topicCounts),
    conceptBreakdown: Object.values(concepts).map((item) => ({ ...item, misconceptionCount: item.misconceptionIds.size, misconceptionIds: [...item.misconceptionIds] })).sort((a, b) => b.occurrences - a.occurrences),
  };
}

export function misconceptionPractice(progress, bank = questionBank, learnerId = progress.learnerId ?? "student") {
  const answeredIds = new Set(progress.answeredQuestionIds ?? []);
  return getMisconceptionRecords(progress, learnerId).map((record) => {
    const contexts = Object.entries(record.conceptCounts ?? { [`${record.topic}::${record.concept}`]: record.occurrenceCount })
      .map(([key, count]) => {
        const [topic, ...conceptParts] = key.split("::");
        return { topic, concept: conceptParts.join("::"), count };
      })
      .sort((a, b) => b.count - a.count);
    let matchingQuestions = contexts.flatMap(({ topic, concept }) => bank.filter((question) => question.topic === topic && question.concept === concept));
    matchingQuestions = [...new Map(matchingQuestions.map((question) => [question.id, question])).values()];
    const unanswered = matchingQuestions.filter((question) => !answeredIds.has(question.id));
    const recommendations = unanswered.length ? unanswered : matchingQuestions;
    const primaryContext = contexts[0] ?? { topic: record.topic, concept: record.concept };
    const practiceQuestions = recommendations.slice(0, 3).map((question) => ({ id: question.id, topic: question.topic, concept: question.concept, difficulty: question.difficulty, unanswered: !answeredIds.has(question.id) }));
    const practice = practiceQuestions.length
      ? unanswered.length
        ? `Practice ${primaryContext.concept} with ${practiceQuestions.map((question) => question.id).join(", ")}; unanswered questions are prioritized.`
        : `Relevant ${primaryContext.concept} questions exist, but they have all been answered already.`
      : `No questions in the bank match ${primaryContext.concept} in ${primaryContext.topic}.`;
    return { ...record, flagged: record.isFlagged, concept: primaryContext.concept, topic: primaryContext.topic, contexts, practiceQuestions, practice };
  }).sort((a, b) => Number(b.isFlagged) - Number(a.isFlagged) || b.occurrenceCount - a.occurrenceCount);
}