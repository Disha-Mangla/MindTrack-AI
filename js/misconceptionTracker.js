export function recordMisconception(progress, question, selectedAnswer, result) {
  if (result.correct) return null;
  const mapped = question.misconceptionMap[selectedAnswer];
  if (!mapped) return null;
  const current = progress.misconceptions[mapped.id] ?? {
    id: mapped.id,
    description: mapped.description,
    count: 0,
    topics: {},
    concepts: {},
    lastSeen: null,
  };
  current.count += 1;
  current.topics[question.topic] = (current.topics[question.topic] ?? 0) + 1;
  current.concepts[question.concept] = (current.concepts[question.concept] ?? 0) + 1;
  current.lastSeen = result.timestamp;
  progress.misconceptions[mapped.id] = current;
  return current;
}

export function misconceptionPractice(progress, questionBank) {
  const records = Object.values(progress.misconceptions);
  return records.map((record) => {
    const topConcept = Object.entries(record.concepts).sort((a, b) => b[1] - a[1])[0]?.[0];
    const practiceQuestion = questionBank.find((question) => question.concept === topConcept && question.misconceptionMap && Object.values(question.misconceptionMap).some((entry) => entry.id === record.id));
    return {
      ...record,
      flagged: record.count >= 2,
      concept: topConcept ?? "Concept review",
      topic: Object.entries(record.topics).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "",
      practiceQuestion,
      practice: practiceQuestion ? `Review ${practiceQuestion.concept} with a targeted ${practiceQuestion.difficulty.toLowerCase()} question.` : "Revisit this idea with a short topic review.",
    };
  }).sort((a, b) => Number(b.flagged) - Number(a.flagged) || b.count - a.count);
}