const minutesToMs = 60000;
const intervals = [1, 3, 7, 14];
const practiceSlug = /^[a-z0-9-]{1,50}$/;
const practiceId = /^practice-([a-z0-9-]{1,50})--([a-z0-9-]{1,50})$/;
export const reviewStorageKey = "allen-mistakes-v1";
export const subjects = {math: "数学", physics: "物理", stats: "统计学", other: "其他"};
export const reasons = {concept: "概念与公式", reading: "审题与条件", calculation: "计算失误",
  steps: "步骤与表达", time: "时间分配", other: "其他"};

export function dateKey(now = new Date(), offset = 0) {
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
  return [day.getFullYear(), day.getMonth() + 1, day.getDate()].map(part => String(part).padStart(2, "0")).join("-");
}

export function newReview(fields, id, now = new Date()) {
  return {...fields, id, streak: 0, next: dateKey(now, intervals[0]), updatedAt: now.getTime()};
}

export function reviewResult(note, passed, now = new Date()) {
  const streak = passed ? Math.min(note.streak + 1, intervals.length) : 0;
  return {...note, streak, next: streak === intervals.length ? null : dateKey(now, intervals[streak]),
    updatedAt: Math.max(now.getTime(), note.updatedAt + 1)};
}

export function withReviewLock(action) {
  return navigator.locks
    ? navigator.locks.request(reviewStorageKey, action)
    : Promise.resolve().then(action);
}

export function readReviews(items) {
  if (!Array.isArray(items)) throw new TypeError("Expected a list of review entries");
  return items.map(note => {
    if (!note || typeof note.id !== "string" || !/^[\w-]{1,100}$/.test(note.id)
      || typeof note.title !== "string" || !note.title.trim() || note.title.length > 100
      || !Object.hasOwn(subjects, note.subject) || !Object.hasOwn(reasons, note.reason)
      || typeof note.note !== "string" || note.note.length > 1500
      || !Number.isInteger(note.streak) || note.streak < 0 || note.streak > intervals.length
      || !Number.isSafeInteger(note.updatedAt) || note.updatedAt < 0
      || (note.streak === intervals.length ? note.next !== null
        : typeof note.next !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(note.next)
          || new Date(note.next + "T00:00:00Z").toString() === "Invalid Date"
          || new Date(note.next + "T00:00:00Z").toISOString().slice(0, 10) !== note.next)) {
      throw new TypeError("Invalid review entry");
    }
    const {id, title, subject, reason, note: text, streak, next, updatedAt} = note;
    const record = {id, title, subject, reason, note: text, streak, next, updatedAt};
    const {topic, question} = note.source ?? {};
    if (typeof topic === "string" && practiceSlug.test(topic)
      && typeof question === "string" && practiceSlug.test(question)) {
      record.source = {topic, question};
    } else {
      const embedded = id.match(practiceId);
      if (embedded) record.source = {topic: embedded[1], question: embedded[2]};
    }
    return record;
  });
}

export function mergeReviews(current, incoming) {
  const byId = new Map(current.map(note => [note.id, note]));
  for (const note of incoming) {
    const saved = byId.get(note.id);
    if (!saved || note.updatedAt > saved.updatedAt) byId.set(note.id, note);
  }
  return Array.from(byId.values());
}

export const isDue = (entry, today) => entry.next !== null && entry.next <= today;

export function resetTimer(minutes = 25) {
  return {minutes, phase: "idle", left: minutes * minutesToMs, end: 0};
}

export function readTimer(value, now = Date.now()) {
  if (!value || !Number.isInteger(value.minutes) || value.minutes < 1 || value.minutes > 240
    || !["idle", "running", "paused", "done"].includes(value.phase)
    || !Number.isSafeInteger(value.left) || value.left < 0 || value.left > value.minutes * minutesToMs
    || !Number.isSafeInteger(value.end) || value.end < 0) return resetTimer();
  if (value.phase === "idle") return resetTimer(value.minutes);
  if (value.phase === "done" || value.left === 0 || (value.phase === "running" && value.end <= now)) {
    return {minutes: value.minutes, phase: "done", left: 0, end: 0};
  }
  return value;
}

export function remainingTime(timer, now = Date.now()) {
  return timer.phase === "running" ? Math.max(0, Math.min(timer.left, timer.end - now)) : timer.left;
}

export function toggleTimer(timer, now = Date.now()) {
  const current = readTimer(timer, now);
  if (timer?.phase === "running" && current.phase === "done") return current;
  if (current.phase === "running") return {...current, phase: "paused", left: remainingTime(current, now), end: 0};
  const left = current.phase === "done" ? current.minutes * minutesToMs : current.left;
  return {...current, phase: "running", left, end: now + left};
}

export function clockText(ms) {
  const seconds = Math.ceil(ms / 1000);
  return [Math.floor(seconds / 60), seconds % 60].map(part => String(part).padStart(2, "0")).join(":");
}
