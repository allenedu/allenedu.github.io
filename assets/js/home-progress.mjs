import {routeBank} from "./route-state.mjs?v=1";
import {practiceProgressKey, readResponses, progressFor} from "./practice-state.mjs?v=2";
import {readAttempt, expireAttempt, quizStorageKey} from "./quiz-state.mjs?v=1";
import {readWritten, writtenKey} from "./written-state.mjs?v=1";
import {readTask, recentTaskKey, taskProgressPrefix} from "./task-state.mjs?v=1";
import {dateKey, isDue, readReviews, reviewStorageKey} from "./study-state.mjs?v=2";

// Use the same validation as the exercise pages. Only titles and completion
// counts belong on the home screen, never text from a student's draft.
export function homeProgress(data, getItem, now = new Date()) {
  const bank = routeBank(data);
  const cards = [];
  const extra = [];
  let refreshAt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  function raw(key) {
    try { return getItem(key); } catch { return null; }
  }
  function read(key) {
    try { return JSON.parse(raw(key)); } catch { return null; }
  }
  const count = (n, total) => "已作答 " + n + " / " + total + " 题";
  const group = items => {
    if (items.length) cards.push(items[0]);
    extra.push(...items.slice(1));
  };

  const quizzes = [];
  for (const set of bank.quiz.values()) {
    const attempt = expireAttempt(readAttempt(set, read(quizStorageKey(set.id))), now.getTime());
    if (!attempt || attempt.submittedAt !== null) continue;
    if (attempt.deadline !== null) refreshAt = Math.min(refreshAt, attempt.deadline);
    quizzes.push({
      action: attempt.deadline === null ? "继续自测" : "限时自测中",
      title: set.title, detail: count(Object.keys(attempt.answers).length, set.questions.length),
      dest:"quizUrl", hash:"#take/" + set.id,
      deadline: attempt.deadline ?? Infinity, last: attempt.startedAt
    });
  }
  group(quizzes.sort((a, b) => a.deadline - b.deadline || b.last - a.last));

  try {
    const today = dateKey(now);
    const due = readReviews(read(reviewStorageKey) ?? []).filter(note => isDue(note, today)).length;
    if (due) cards.push({action:"复做错题", title:"今日待复习", detail:due + " 道题", dest:"reviewUrl", hash:""});
  } catch { /* A damaged notebook should not hide other work. */ }

  function practice(topic, task = false) {
    const key = task ? taskProgressPrefix + topic.taskRoute : practiceProgressKey(topic.id);
    const progress = progressFor(topic, readResponses(topic, read(key)));
    if (!progress.attempted || !progress.remaining.length) return null;
    return {
      action:task ? "继续学习任务" : "继续专题练习", title:topic.title,
      detail:count(progress.attempted, topic.questions.length), dest:"practiceUrl",
      hash:(task ? topic.taskRoute : "#" + topic.id) + "/" + progress.remaining[0].id,
      last:progress.last
    };
  }
  const route = raw(recentTaskKey);
  if (route?.startsWith("#task/")) {
    const [, title, selection] = route.split("/");
    const task = readTask(title, selection, bank.practice);
    const card = task?.taskRoute === route && practice(task, true);
    if (card) cards.push(card);
  }
  group([...bank.practice.values()].map(topic => practice(topic)).filter(Boolean).sort((a,b) => b.last - a.last));

  const drafts = [];
  for (const exercise of bank.written.values()) {
    const work = readWritten(exercise, read(writtenKey(exercise.id)));
    if (work.assessed || !(work.draft.trim() || work.revealed || work.selected.length)) continue;
    drafts.push({
      action:"继续解题训练", title:exercise.title,
      detail:work.revealed || work.selected.length ? "待完成自评" : "草稿已保存",
      dest:"writtenUrl", hash:"#" + exercise.id
    });
  }
  group(drafts);

  const todo = [], missed = [];
  for (const item of data.reading) {
    const response = raw("allen-exam-reading-v1-" + item.id);
    if (!item.options.includes(response)) todo.push(item);
    else if (response !== item.correct) missed.push(item);
  }
  const target = todo[0] ?? missed[0];
  if (target && todo.length < data.reading.length) {
    cards.push({
      action:todo.length ? "继续审题训练" : "重练审题错题", title:target.title,
      detail:count(data.reading.length - todo.length, data.reading.length) + (missed.length ? " · " + missed.length + " 题待重做" : ""),
      dest:"readingUrl", hash:"#" + target.id
    });
  }
  return {cards:cards.concat(extra), refreshAt};
}
