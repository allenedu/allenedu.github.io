import {practiceProgressKey, progressFor, readResponses} from "./practice-state.mjs?v=2";
import {expireAttempt, gradeAttempt, quizStorageKey, readAttempt} from "./quiz-state.mjs?v=1";
import {readWritten, writtenKey, writtenReport} from "./written-state.mjs?v=1";

export const routeStepKey = (route, step) => "allen-route-check-v1-" + route + "--" + step;

const ready = {phase: "ready"};
const index = (items, transform) => new Map(items.map(item => [item.id, transform(item)]));

function restoreQuestions(topic) {
  return {...topic, questions: topic.questions.map(question => ({
    ...question,
    options: question.choices ? {length: question.choices} : null
  }))};
}

export function routeBank(data) {
  return {
    practice: index(data.practice, restoreQuestions),
    quiz: index(data.quiz, restoreQuestions),
    written: index(data.written, exercise => exercise)
  };
}

export function stepProgress(route, step, bank, read, now = Date.now()) {
  if (step.kind === "learn" || step.kind === "lab") {
    return read(routeStepKey(route, step.id)) === true ? {phase: "done", detail: "已自检"} : ready;
  }

  const source = bank[step.kind]?.get(step.ref);
  if (!source) return ready;
  if (step.kind === "practice") {
    const progress = progressFor(source, readResponses(source, read(practiceProgressKey(source.id))));
    if (!progress.attempted) return ready;
    if (progress.remaining.length) return {
      phase: "active",
      detail: "已检查 " + progress.attempted + " / " + source.questions.length + " 题",
      action: "继续专题练习"
    };
    return {
      phase: "done",
      detail: "已练完 · 答对 " + progress.correct + " / " + source.questions.length + " 题",
      action: "看专题小结",
      review: progress.review.length > 0
    };
  }

  if (step.kind === "quiz") {
    const attempt = expireAttempt(readAttempt(source, read(quizStorageKey(source.id))), now);
    if (!attempt) return ready;
    const grade = gradeAttempt(source, attempt);
    if (attempt.submittedAt === null) return {
      phase: "active",
      detail: "已作答 " + grade.answered + " / " + source.questions.length + " 题",
      action: "继续自测"
    };
    return {
      phase: "done",
      detail: "已交卷 · 答对 " + grade.correct + " / " + source.questions.length + " 题",
      action: "看自测结果",
      review: grade.review.length > 0
    };
  }

  const attempt = readWritten(source, read(writtenKey(source.id)));
  if (attempt.assessed) {
    const report = writtenReport(source, attempt.selected);
    return {
      phase: "done",
      detail: "已自评 · " + report.score + " / " + report.total + " 分",
      action: "看书面题自评",
      review: report.needs.length > 0
    };
  }
  if (attempt.draft.trim() || attempt.revealed || attempt.selected.length) return {
    phase: "active",
    detail: attempt.revealed ? "自评中" : "已有草稿",
    action: "继续解题"
  };
  return ready;
}

export function nextStep(items) {
  const active = items.find(item => item.progress.phase === "active");
  if (active) return {mode: "resume", item: active};
  const pending = items.find(item => item.progress.phase === "ready");
  if (pending) return {mode: "next", item: pending};
  for (const kind of ["quiz", "written", "practice"]) {
    const weak = items.find(item => item.step.kind === kind && item.progress.review);
    if (weak) return {mode: "review", item: weak};
  }
  return {mode: "finish", item: null};
}
