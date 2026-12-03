export function question(id, topic, concept, difficulty, prompt, options, correctAnswer, explanation, wrongAnswers) {
  const misconceptionMap = {};
  options.forEach((option, index) => {
    if (index !== correctAnswer) {
      const [misconceptionId, description] = wrongAnswers[index];
      misconceptionMap[index] = { id: misconceptionId, description };
    }
  });
  return { id, topic, concept, difficulty, question: prompt, options, correctAnswer, explanation, misconceptionMap };
}
