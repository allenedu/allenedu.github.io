import {answerStatus, readResponses} from "./practice-state.mjs?v=4";
import {dateKey, readReviews, reviewStorageKey} from "./study-state.mjs?v=2";

export const planKey = "allen-plan-v1";
export const favoritesKey = "allen-question-favorites-v1";
export const activityKey = "allen-weekly-activity-v1";
export const topicProgressPrefix = "allen-practice-v1-";
export const challengePrefix = "allen-timed-run-v1:";
export const paperLogKey = "allen-paper-log-v1";

export function readLocal(key, fallback) {
  const value = localStorage.getItem(key);
  return value === null ? fallback : JSON.parse(value);
}

export function dayDistance(start, end) {
  const timestamp = day => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return NaN;
    const value = new Date(day + "T00:00:00Z");
    return Number.isFinite(value.getTime()) && value.toISOString().slice(0, 10) === day ? value.getTime() : NaN;
  };
  return (timestamp(end) - timestamp(start)) / 86400000;
}

export function durationText(ms) {
  const seconds = Math.round(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  return minutes ? minutes + " 分 " + String(seconds % 60).padStart(2, "0") + " 秒" : seconds + " 秒";
}

export function topicStats(topic, raw) {
  const saved = readResponses(topic, raw);
  let attempted = 0, correct = 0, timed = 0, duration = 0, latest = 0;
  for (const item of topic.questions) {
    const response = saved[item.id];
    if (!response) continue;
    attempted++;
    correct += Number(answerStatus(item, response.answer) === "correct");
    latest = Math.max(latest, response.checkedAt);
    if (response.durationMs !== undefined) {
      timed++;
      duration += response.durationMs;
    }
  }
  return {attempted, correct, timed, duration, latest, total: topic.questions.length};
}

export function changeStored(key, fallback, change) {
  const apply = () => {
    const next = change(readLocal(key, fallback));
    localStorage.setItem(key, JSON.stringify(next));
    return next;
  };
  return navigator.locks ? navigator.locks.request(key, apply) : Promise.resolve().then(apply);
}

export function readFavorites() {
  const entries = readLocal(favoritesKey, []);
  if (!Array.isArray(entries)) throw new TypeError("Invalid favorites");
  return entries.filter(entry => typeof entry === "string");
}

export function toggleFavorite(ref) {
  return changeStored(favoritesKey, [], items => items.includes(ref)
    ? items.filter(item => item !== ref) : [...items, ref]);
}

export function recordActivity(topicId, result, durationMs, mode, when = new Date(), evidence) {
  const today = dateKey(when);
  return changeStored(activityKey, {}, previous => {
    const recent = Object.fromEntries(Object.entries(previous).filter(([day]) => day >= dateKey(when, -55)));
    const day = recent[today] ?? {};
    const item = day[topicId] ?? {attempts: 0, correct: 0, durationMs: 0, replays: 0};
    return {...recent, [today]: {...day, [topicId]: {
      attempts: item.attempts + 1,
      correct: item.correct + Number(result === "correct"),
      durationMs: item.durationMs + durationMs,
      replays: item.replays + Number(mode === "review"),
      items: evidence ? {...item.items, [evidence.ref]: evidence} : item.items
    }}};
  });
}

export function practiceEvidence() {
  const days = readLocal(activityKey, {});
  return Object.values(days).flatMap(day => Object.values(day).flatMap(row => Object.values(row.items ?? {})));
}

export function weekActivity(end = new Date()) {
  const records = readLocal(activityKey, {});
  return Array.from({length: 7}, (_, i) => {
    const day = dateKey(end, i - 6);
    const total = Object.values(records[day] ?? {}).reduce((sum, row) => ({
      attempts: sum.attempts + row.attempts, correct: sum.correct + row.correct,
      durationMs: sum.durationMs + row.durationMs, replays: sum.replays + row.replays
    }), {attempts: 0, correct: 0, durationMs: 0, replays: 0});
    return {day, ...total};
  });
}

export function studySnapshot() {
  return {
    plan: readLocal(planKey, {exam: "", examName: "", items: []}),
    favorites: readFavorites(),
    reviews: readReviews(readLocal(reviewStorageKey, [])),
    papers: readLocal(paperLogKey, []),
    week: weekActivity()
  };
}

export function changePlan(change) {
  return changeStored(planKey, {exam: "", examName: "", items: []}, change);
}

export function changePapers(change) {
  return changeStored(paperLogKey, [], change);
}

export function sampleRefs(refs, count, random = Math.random) {
  const candidates = [...new Set(refs)];
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  return candidates.slice(0, count);
}

export function csvCell(value) {
  let text = String(value ?? "");
  if (/^[\s\uFEFF]*[=+\-@]/u.test(text) || /^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
