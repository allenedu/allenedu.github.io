const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;

export function numberValue(raw) {
  if (typeof raw !== "string") return NaN;
  const parts = raw.normalize("NFKC").replaceAll("−", "-").trim().split("/").map(part => part.trim());
  if (parts.length > 2 || parts.some(part => !decimal.test(part))) return NaN;
  const [numerator, denominator = 1] = parts.map(Number);
  const value = numerator / denominator;
  return Number.isFinite(numerator) && Number.isFinite(denominator) && Number.isFinite(value) ? value : NaN;
}

export function answerStatus(question, answer) {
  if (answer === null) return "skipped";
  if (question.options) {
    if (!Number.isInteger(answer) || answer < 0 || answer >= question.options.length) return "invalid";
    return answer === question.answer ? "correct" : "incorrect";
  }
  const number = numberValue(answer);
  if (!Number.isFinite(number)) return "invalid";
  const tolerance = question.tolerance ?? 1e-10;
  return Math.abs(number - question.answer) <= tolerance ? "correct" : "incorrect";
}

export function readResponses(topic, stored) {
  const result = {};
  for (const question of topic.questions) {
    const entry = stored?.[question.id];
    if (!entry || typeof entry.hint !== "boolean" || !Number.isSafeInteger(entry.checkedAt)
      || entry.checkedAt < 0 || answerStatus(question, entry.answer) === "invalid") continue;
    const response = {answer: entry.answer, hint: entry.hint, checkedAt: entry.checkedAt};
    if (Number.isSafeInteger(entry.durationMs) && entry.durationMs >= 0) response.durationMs = entry.durationMs;
    result[question.id] = response;
  }
  return result;
}

export function progressFor(topic, responses) {
  const checked = topic.questions.filter(question => Object.hasOwn(responses, question.id));
  const correct = checked.filter(question => answerStatus(question, responses[question.id].answer) === "correct");
  return {
    attempted: checked.length,
    independent: correct.filter(question => !responses[question.id].hint).length,
    correct: correct.length,
    remaining: topic.questions.filter(question => !Object.hasOwn(responses, question.id)),
    review: checked.filter(question => {
      const response = responses[question.id];
      return response.hint || answerStatus(question, response.answer) !== "correct";
    }),
    last: Math.max(0, ...checked.map(question => responses[question.id].checkedAt))
  };
}

export function practiceReviewId(topic, question) {
  return "practice-" + topic.id + "--" + question.id;
}
