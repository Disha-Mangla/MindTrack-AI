const STORAGE_KEY = "mindtrack-ai-progress-v1";

function createLearnerData() {
  return {
    history: [],
    answeredQuestionIds: [],
    difficulty: "Medium",
    consecutiveCorrect: 0,
    adaptationHistory: [],
  };
}

function captureActiveLearner(progress) {
  progress.learnerDataById ??= {};
  progress.learnerDataById[progress.learnerId] = {
    history: progress.history,
    answeredQuestionIds: progress.answeredQuestionIds,
    difficulty: progress.difficulty,
    consecutiveCorrect: progress.consecutiveCorrect,
    adaptationHistory: progress.adaptationHistory,
  };
}

function activateLearner(progress, learnerId) {
  progress.learnerId = learnerId;
  progress.learnerDataById[learnerId] ??= createLearnerData();
  const learner = progress.learnerDataById[learnerId];
  progress.history = learner.history;
  progress.answeredQuestionIds = learner.answeredQuestionIds;
  progress.difficulty = learner.difficulty;
  progress.consecutiveCorrect = learner.consecutiveCorrect;
  progress.adaptationHistory = learner.adaptationHistory;
  progress.misconceptionsByLearner[learnerId] ??= { records: {}, processedEvents: {} };
  progress.misconceptions = progress.misconceptionsByLearner[learnerId].records;
}

export function createInitialProgress() {
  const student = createLearnerData();
  return {
    learnerId: "student",
    learnerDataById: { student, "student-2": createLearnerData() },
    ...student,
    misconceptions: {},
    misconceptionsByLearner: {
      student: { records: {}, processedEvents: {} },
      "student-2": { records: {}, processedEvents: {} },
    },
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
      learnerDataById: saved.learnerDataById && typeof saved.learnerDataById === "object" ? saved.learnerDataById : {},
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
    for (const [learnerId, learner] of Object.entries(progress.learnerDataById)) {
      learner.history = Array.isArray(learner.history) ? learner.history : [];
      learner.answeredQuestionIds = Array.isArray(learner.answeredQuestionIds) ? learner.answeredQuestionIds : [];
      learner.adaptationHistory = Array.isArray(learner.adaptationHistory) ? learner.adaptationHistory : [];
      learner.difficulty ??= "Medium";
      learner.consecutiveCorrect ??= 0;
      progress.misconceptionsByLearner[learnerId] ??= { records: {}, processedEvents: {} };
    }
    if (!progress.learnerDataById[progress.learnerId]) {
      progress.learnerDataById[progress.learnerId] = {
        history: progress.history,
        answeredQuestionIds: progress.answeredQuestionIds,
        difficulty: progress.difficulty,
        consecutiveCorrect: progress.consecutiveCorrect,
        adaptationHistory: progress.adaptationHistory,
      };
    }
    progress.learnerDataById["student-2"] ??= createLearnerData();
    progress.misconceptionsByLearner["student-2"] ??= { records: {}, processedEvents: {} };
    activateLearner(progress, progress.learnerId);
    return progress;
  } catch {
    return createInitialProgress();
  }
}

export function saveProgress(progress) {
  progress.updatedAt = new Date().toISOString();
  captureActiveLearner(progress);
  const learnerId = progress.learnerId ?? "student";
  progress.misconceptionsByLearner ??= {};
  progress.misconceptionsByLearner[learnerId] ??= { records: progress.misconceptions ?? {}, processedEvents: {} };
  progress.misconceptionsByLearner[learnerId].records = progress.misconceptions ?? progress.misconceptionsByLearner[learnerId].records;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
}

export function switchLearner(progress, learnerId) {
  if (!learnerId || learnerId === progress.learnerId) return progress;
  saveProgress(progress);
  progress.learnerDataById ??= {};
  progress.misconceptionsByLearner ??= {};
  progress.learnerDataById[learnerId] ??= createLearnerData();
  progress.misconceptionsByLearner[learnerId] ??= { records: {}, processedEvents: {} };
  activateLearner(progress, learnerId);
  saveProgress(progress);
  return progress;
}

export function resetProgress() {
  localStorage.removeItem(STORAGE_KEY);
  return createInitialProgress();
}