export const MAX_QUESTIONS = 5;
export const MAX_QUESTION_LENGTH = 1000;

export function isInterviewQuestion(value) {
  return typeof value === "string" && value.trim().length > 0 && value.length <= MAX_QUESTION_LENGTH;
}

function isFeedbackList(value) {
  return Array.isArray(value) && value.length <= 20 &&
    value.every(item => typeof item === "string" && item.trim().length > 0 && item.length <= 2000);
}

export function isInterviewFeedback(value, questionNumber) {
  return Number.isInteger(questionNumber) && questionNumber >= 1 && questionNumber <= MAX_QUESTIONS &&
    value !== null && typeof value === "object" &&
    Number.isInteger(value.score) && value.score >= 0 && value.score <= 100 &&
    typeof value.feedback === "string" && value.feedback.trim().length > 0 && value.feedback.length <= 8000 &&
    isFeedbackList(value.strengths) && isFeedbackList(value.improvements) &&
    (questionNumber === MAX_QUESTIONS
      ? value.nextQuestion === null || isInterviewQuestion(value.nextQuestion)
      : isInterviewQuestion(value.nextQuestion));
}
