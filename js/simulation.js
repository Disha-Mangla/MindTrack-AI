import { questionBank, topics, difficulties } from "./questions.js";
import { createAdaptiveState, selectQuestion, evaluateAnswer } from "./adaptiveEngine.js";
import { recordMisconception } from "./misconceptionTracker.js";

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ value >>> 15, value | 1);
    value ^= value + Math.imul(value ^ value >>> 7, value | 61);
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
}

function buildMisconceptionIdFrequency() {
  const frequency = {};
  for (const question of questionBank) {
    for (const mapping of Object.values(question.misconceptionMap ?? {})) {
      frequency[mapping.id] = (frequency[mapping.id] ?? 0) + 1;
    }
  }
  return frequency;
}

const misconceptionFrequency = buildMisconceptionIdFrequency();

function chooseWrongOption(question, random, reinforcePatterns, existingMisconceptions = {}) {
  const mappedOptions = Object.keys(question.misconceptionMap ?? {}).map(Number);
  if (!mappedOptions.length) return (question.correctAnswer + 1) % question.options.length;
  if (!reinforcePatterns) return mappedOptions[Math.floor(random() * mappedOptions.length)];

  const commonId = [...new Set(mappedOptions.map((option) => question.misconceptionMap[option].id))]
    .sort((a, b) => {
      const observedDifference = (existingMisconceptions[b]?.occurrenceCount ?? 0) - (existingMisconceptions[a]?.occurrenceCount ?? 0);
      if (reinforcePatterns && observedDifference !== 0) return observedDifference;
      const mappedFrequencyDifference = (misconceptionFrequency[b] ?? 0) - (misconceptionFrequency[a] ?? 0);
      return mappedFrequencyDifference || a.localeCompare(b);
    })[0];
  const commonOptions = mappedOptions.filter((option) => question.misconceptionMap[option].id === commonId);
  return commonOptions[Math.floor(random() * commonOptions.length)];
}

export function runLearnerSimulation({ name, correctProbability, seed, questions = 15, topic = null, reinforcePatterns = false }) {
  const progress = createAdaptiveState(topic);
  progress.learnerId = `simulation:${name}`;
  progress.misconceptions = {};
  progress.misconceptionsByLearner = {
    [progress.learnerId]: { records: progress.misconceptions, processedEvents: {} },
  };
  const random = seededRandom(seed);
  const path = [];
  const limit = Math.max(0, Math.min(Number(questions) || 0, topic ? questionBank.filter((question) => question.topic === topic).length : questionBank.length));
  for (let index = 0; index < limit; index += 1) {
    const levelBeforeSelection = progress.currentDifficulty;
    const question = selectQuestion(progress, [], { topic });
    if (!question) break;
    progress.currentQuestion = question;
    const correct = random() < correctProbability;
    const selectedAnswer = correct ? question.correctAnswer : chooseWrongOption(question, random, reinforcePatterns, progress.misconceptions);
    const result = evaluateAnswer(progress, question, selectedAnswer);
    const tracking = recordMisconception(progress, question, selectedAnswer, result, {
      learnerId: progress.learnerId,
      eventId: `${name}:${seed}:${question.id}`,
    });
    path.push({
      step: index + 1,
      questionId: question.id,
      topic: question.topic,
      concept: question.concept,
      correct: result.correct,
      selectedAnswer,
      selectedOption: question.options[selectedAnswer],
      correctOption: question.options[question.correctAnswer],
      explanation: question.explanation,
      difficulty: question.difficulty,
      requestedDifficulty: levelBeforeSelection,
      levelAfter: result.difficultyAfter,
      previousDifficulty: result.previousDifficulty,
      newDifficulty: result.newDifficulty,
      decision: result.decision,
      selectionReason: question.difficulty === levelBeforeSelection
        ? `Matched the current ${levelBeforeSelection} difficulty in ${topic ?? "all topics"}.`
        : `No unanswered ${levelBeforeSelection} questions remained in ${topic ?? "the selected pool"}; selected nearest available ${question.difficulty}.`,
      misconceptionId: tracking.record?.misconceptionId ?? null,
      misconceptionName: tracking.record?.misconceptionName ?? null,
      misconceptionDescription: result.misconception?.description ?? null,
      misconceptionOccurrenceCount: tracking.record?.occurrenceCount ?? null,
      misconceptionFlagged: tracking.record?.isFlagged ?? false,
      mappingMissing: !correct && tracking.status === "missing-mapping",
    });
  }
  const correct = progress.history.filter((answer) => answer.correct).length;
  const misconceptions = Object.values(progress.misconceptions ?? {}).sort((a, b) => b.occurrenceCount - a.occurrenceCount);
  const difficultyDistribution = Object.fromEntries(difficulties.map((difficulty) => [difficulty, path.filter((step) => step.difficulty === difficulty).length]));
  const topicStats = (topic ? [topic] : topics).map((selectedTopic) => {
    const answers = progress.history.filter((answer) => answer.topic === selectedTopic);
    return { topic: selectedTopic, attempted: answers.length, correct: answers.filter((answer) => answer.correct).length, incorrect: answers.filter((answer) => !answer.correct).length, accuracy: answers.length ? Math.round(answers.filter((answer) => answer.correct).length / answers.length * 100) : null };
  });
  return {
    name,
    topic,
    seed,
    history: progress.history,
    path,
    difficulty: progress.currentDifficulty,
    accuracy: progress.history.length ? Math.round(correct / progress.history.length * 100) : null,
    correct,
    attempted: progress.history.length,
    incorrect: progress.incorrectCount,
    difficultyDistribution,
    misconceptions,
    flagged: misconceptions.filter((item) => item.isFlagged),
    topicStats,
    completed: progress.history.length >= limit || !selectQuestion(progress, [], { topic }),
    limit,
  };
}

export function runStrongSimulation({ topic = null, questions = 15 } = {}) {
  return runLearnerSimulation({ name: "Strong learner", correctProbability: 0.88, seed: 78213, questions, topic, reinforcePatterns: false });
}

export function runWeakSimulation({ topic = null, questions = 15 } = {}) {
  let support = runLearnerSimulation({ name: "Weak learner", correctProbability: 0.32, seed: 128, questions, topic, reinforcePatterns: true });
  if (!support.flagged.length) {
    let best = support;
    for (let seed = 1; seed <= 96; seed += 1) {
      const candidate = runLearnerSimulation({ name: "Weak learner", correctProbability: 0.32, seed, questions, topic, reinforcePatterns: true });
      if (candidate.flagged.length > best.flagged.length) best = candidate;
      if (candidate.flagged.length) {
        best = candidate;
        break;
      }
    }
    support = best;
  }
  return support;
}

export function runComparison({ topic = null, questions = 15 } = {}) {
  return {
    topic,
    questions,
    strong: runStrongSimulation({ topic, questions }),
    support: runWeakSimulation({ topic, questions }),
  };
}

export function createSimulationResultsState() {
  return { topic: null, questions: 15, strong: null, support: null };
}

export function resetSimulationResultsState() {
  return createSimulationResultsState();
}

export { topics as simulationTopics };