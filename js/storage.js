const STORAGE_KEY = "mindtrack-ai-progress-v1";

export function createInitialProgress() {
  return {
    learnerId: "student",
    history: [],
    answeredQuestionIds: [],
    difficulty: "Medium",
    consecutiveCorrect: 0,
    misconceptions: {},
    misconceptionsByLearner: { student: { records: {}, processedEvents: {} } },
    adaptationHistory: [],
    updatedAt: null,
  };
}

export function loadProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved || typeof saved !== "object") return createInitialProgress();
    const progress = {
      ...createInitialProgress(),
      ...saved,
      history: Array.isArray(saved.history) ? saved.history : [],
      answeredQuestionIds: Array.isArray(saved.answeredQuestionIds) ? saved.answeredQuestionIds : [],
      misconceptions: saved.misconceptions && typeof saved.misconceptions === "object" ? saved.misconceptions : {},
      adaptationHistory: Array.isArray(saved.adaptationHistory) ? saved.adaptationHistory : [],
      learnerId: typeof saved.learnerId === "string" ? saved.learnerId : "student",
    };
    progress.misconceptionsByLearner = saved.misconceptionsByLearner && typeof saved.misconceptionsByLearner === "object"
      ? saved.misconceptionsByLearner
      : {};
    if (!progress.misconceptionsByLearner[progress.learnerId]) {
      const legacyRecords = saved.misconceptions && typeof saved.misconceptions === "object" ? saved.misconceptions : {};
      progress.misconceptionsByLearner[progress.learnerId] = {
        records: Object.fromEntries(Object.entries(legacyRecords).map(([id, record]) => {
          const topic = Object.keys(record.topics ?? {})[0] ?? record.topic ?? "";
          const concept = Object.keys(record.concepts ?? {})[0] ?? record.concept ?? "";
          const count = record.occurrenceCount ?? record.count ?? 0;
          return [id, {
            id,
            misconceptionId: id,
            misconceptionName: record.misconceptionName ?? id.replaceAll("_", " "),
            description: record.description ?? "Previously detected misconception.",
            descriptionVariants: [record.description].filter(Boolean),
            topic,
            concept,
            topicCounts: record.topics ?? (topic ? { [topic]: count } : {}),
            conceptCounts: Object.fromEntries(Object.entries(record.concepts ?? {}).map(([name, occurrences]) => [`${topic}::${name}`, occurrences])),
            occurrenceCount: count,
            count,
            affectedQuestionIds: record.affectedQuestionIds ?? [],
            firstDetectedAt: record.firstDetectedAt ?? record.lastSeen ?? null,
            lastDetectedAt: record.lastDetectedAt ?? record.lastSeen ?? null,
            isFlagged: count >= 2,
          }];
        })),
        processedEvents: {},
      };
    }
    const activeStore = progress.misconceptionsByLearner[progress.learnerId];
    activeStore.records ??= {};
    activeStore.processedEvents ??= {};
    progress.misconceptions = activeStore.records;
    return progress;
  } catch {
    return createInitialProgress();
  }
}

export function saveProgress(progress) {
  progress.updatedAt = new Date().toISOString();
  const learnerId = progress.learnerId ?? "student";
  progress.misconceptionsByLearner ??= {};
  progress.misconceptionsByLearner[learnerId] ??= { records: progress.misconceptions ?? {}, processedEvents: {} };
  progress.misconceptionsByLearner[learnerId].records = progress.misconceptions ?? progress.misconceptionsByLearner[learnerId].records;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
}

export function resetProgress() {
  localStorage.removeItem(STORAGE_KEY);
  return createInitialProgress();
}