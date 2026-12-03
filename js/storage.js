const STORAGE_KEY = "mindtrack-ai-progress-v1";

export function createInitialProgress() {
  return {
    history: [],
    answeredQuestionIds: [],
    difficulty: "Medium",
    consecutiveCorrect: 0,
    misconceptions: {},
    adaptationHistory: [],
    updatedAt: null,
  };
}

export function loadProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved || typeof saved !== "object") return createInitialProgress();
    return {
      ...createInitialProgress(),
      ...saved,
      history: Array.isArray(saved.history) ? saved.history : [],
      answeredQuestionIds: Array.isArray(saved.answeredQuestionIds) ? saved.answeredQuestionIds : [],
      misconceptions: saved.misconceptions && typeof saved.misconceptions === "object" ? saved.misconceptions : {},
      adaptationHistory: Array.isArray(saved.adaptationHistory) ? saved.adaptationHistory : [],
    };
  } catch {
    return createInitialProgress();
  }
}

export function saveProgress(progress) {
  progress.updatedAt = new Date().toISOString();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
}

export function resetProgress() {
  localStorage.removeItem(STORAGE_KEY);
  return createInitialProgress();
}