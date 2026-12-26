import {answerStatus} from "./practice-state.mjs";

const wholeTime = value => Number.isSafeInteger(value) && value >= 0;
export const quizStorageKey = id => "allen-self-test-v1-" + id;
export const quizReviewId = (set, question) => "practice-exam-" + set.id + "--" + question.id;

export function startAttempt(set, timed, now = Date.now()) {
  return {
    startedAt: now,
    deadline: timed ? now + set.minutes * 60000 : null,
    submittedAt: null,
    marked: [],
    answers: {}
  };
}

export function readAttempt(set, value) {
  if (!value || !wholeTime(value.startedAt)
    || (value.deadline !== null && (!wholeTime(value.deadline) || value.deadline < value.startedAt))
    || (value.submittedAt !== null && (!wholeTime(value.submittedAt) || value.submittedAt < value.startedAt))) return null;
  const answers = {};
  const marked = [];
  for (const question of set.questions) {
    const answer = value.answers?.[question.id];
    if (question.options ? Number.isInteger(answer) && answer >= 0 && answer < question.options.length
      : typeof answer === "string" && answer.length <= 48 && answer.trim()) answers[question.id] = answer;
    if (Array.isArray(value.marked) && value.marked.includes(question.id)) marked.push(question.id);
  }
  return {startedAt: value.startedAt, deadline: value.deadline, submittedAt: value.submittedAt, marked, answers};
}

export function expireAttempt(attempt, now = Date.now()) {
  if (!attempt || attempt.submittedAt !== null || attempt.deadline === null || attempt.deadline > now) return attempt;
  return {...attempt, submittedAt: attempt.deadline};
}

export function quizStatus(question, answer) {
  if (answer === undefined || answer === "") return "blank";
  return answerStatus(question, answer);
}

export function gradeAttempt(set, attempt) {
  const entries = set.questions.map(question => ({
    question,
    status: quizStatus(question, attempt.answers[question.id])
  }));
  return {
    entries,
    correct: entries.filter(item => item.status === "correct").length,
    answered: entries.filter(item => item.status === "correct" || item.status === "incorrect").length,
    review: entries.filter(item => item.status !== "correct").map(item => item.question)
  };
}
