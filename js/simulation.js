import { questionBank } from "./questions.js";
import { createInitialProgress } from "./storage.js";
import { selectQuestion, evaluateAnswer } from "./adaptiveEngine.js";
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

function repeatedMisconceptionOptions() {
  const counts = {};
  for (const question of questionBank) {
    for (const mapped of Object.values(question.misconceptionMap)) counts[mapped.id] = (counts[mapped.id] ?? 0) + 1;
  }
  return counts;
}

export function runLearnerSimulation({ name, correctProbability, seed, questions = 15, reinforcePatterns = false }) {
  const progress = createInitialProgress();
  const sessionIds = [];
  const random = seededRandom(seed);
  const repeatedIds = repeatedMisconceptionOptions();
  const path = [];
  for (let index = 0; index < questions; index += 1) {
    const question = selectQuestion(progress, sessionIds);
    if (!question) break;
    sessionIds.push(question.id);
    const correct = random() < correctProbability;
    let selectedAnswer = question.correctAnswer;
    if (!correct) {
      const options = Object.keys(question.misconceptionMap).map(Number);
      options.sort((a, b) => {
        const frequencyA = repeatedIds[question.misconceptionMap[a].id] ?? 0;
        const frequencyB = repeatedIds[question.misconceptionMap[b].id] ?? 0;
        return (reinforcePatterns ? frequencyB - frequencyA : 0) || a - b;
      });
      const highestFrequency = repeatedIds[question.misconceptionMap[options[0]].id] ?? 0;
      const tied = options.filter((option) => (repeatedIds[question.misconceptionMap[option].id] ?? 0) === highestFrequency);
      selectedAnswer = reinforcePatterns ? tied[Math.floor(random() * tied.length)] : options[Math.floor(random() * options.length)];
    }
    const result = evaluateAnswer(progress, question, selectedAnswer);
    recordMisconception(progress, question, selectedAnswer, result);
    path.push({
      step: index + 1,
      questionId: question.id,
      topic: question.topic,
      concept: question.concept,
      correct: result.correct,
      difficulty: question.difficulty,
      levelAfter: result.difficultyAfter,
      decision: result.decision,
    });
  }
  const correct = progress.history.filter((answer) => answer.correct).length;
  const misconceptions = Object.values(progress.misconceptions).sort((a, b) => b.count - a.count);
  return {
    name,
    history: progress.history,
    path,
    difficulty: progress.difficulty,
    accuracy: progress.history.length ? Math.round(correct / progress.history.length * 100) : 0,
    correct,
    attempted: progress.history.length,
    misconceptions,
    flagged: misconceptions.filter((item) => item.count >= 2),
    topicStats: [...new Set(questionBank.map((question) => question.topic))].map((topic) => {
      const answers = progress.history.filter((answer) => answer.topic === topic);
      return { topic, attempted: answers.length, accuracy: answers.length ? Math.round(answers.filter((answer) => answer.correct).length / answers.length * 100) : null };
    }),
  };
}

export function runComparison() {
  return {
    strong: runLearnerSimulation({ name: "Strong student", correctProbability: 0.88, seed: 78213, reinforcePatterns: false }),
    support: runLearnerSimulation({ name: "Needs support", correctProbability: 0.3, seed: 93751, reinforcePatterns: true }),
  };
}