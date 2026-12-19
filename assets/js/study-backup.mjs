import {checkinKey, mergeCheckins, readCheckins} from "./exam-plan.mjs";
import {readResponses} from "./practice-state.mjs?v=4";
import {dateKey, mergeReviews, readReviews, reviewStorageKey} from "./study-state.mjs?v=2";
import {readTask, recentTaskKey, taskProgressPrefix} from "./task-state.mjs?v=1";
import {activityKey, challengePrefix, dayDistance, favoritesKey, paperLogKey, planKey, topicProgressPrefix,
  readLocal} from "./learning-progress.mjs?v=2";
import {mockKey, mockLimit, readMockBook, submitMock} from "./mock-state.mjs";
import {indexQuestions} from "./adaptive-study.mjs";
import {mergeStudentRecords, readStudent, studentKey} from "./classroom-model.mjs";

export const backupLimit = 2000000;
const recordId = /^[\w-]{1,100}$/;
const day = value => typeof value === "string" && Number.isFinite(dayDistance(value, value));
const map = value => value !== null && typeof value === "object" && !Array.isArray(value);
const integer = value => Number.isSafeInteger(value) && value >= 0;
const inRange = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const short = (value, limit) => typeof value === "string" && value.length <= limit;
const challengeDate = value => map(value) && Number.isSafeInteger(value.deadline) && value.deadline > 0;

function taskFromRoute(route, topics) {
  if (!short(route, 12000)) return null;
  const [kind, title, refs, extra] = route.split("/");
  if (kind !== "#task" || extra !== undefined) return null;
  const task = readTask(title, refs, topics);
  return task?.taskRoute === route ? task : null;
}

function normalizeRecords(raw, data, pairs, warnings, strict = false) {
  if (!Array.isArray(pairs) || pairs.length > 600) throw new TypeError("Too many keys");
  for (const pair of pairs) {
    if (!Array.isArray(pair) || pair.length !== 2 || !short(pair[0], 12100)) throw new TypeError("Invalid entry");
    const [key, value] = pair;
    try {
      const item = verifyRecord(key, value, data);
      if (item === undefined) {
        if (strict) throw new TypeError("Unknown key");
        continue;
      }
      if (Object.hasOwn(raw, key)) throw new TypeError("Duplicate key");
      raw[key] = item;
    } catch {
      warnings.push(key);
    }
  }
  return raw;
}

function verifyRecord(key, value, {topics, allTopics, index}) {
  if (key === reviewStorageKey) return readReviews(value);
  if (key === studentKey) return readStudent(value);
  if (key === checkinKey) return readCheckins(value);
  if (key === favoritesKey) {
    if (!Array.isArray(value) || !value.every(ref => index.has(ref))) throw new TypeError("Invalid favorites");
    return [...new Set(value)];
  }
  if (key === planKey) {
    if (!map(value) || !(value.exam === "" || day(value.exam)) || !short(value.examName, 64)
      || !Array.isArray(value.items) || value.items.length > 2000) throw new TypeError("Invalid plan");
    const items = value.items.map(item => {
      if (!map(item) || !recordId.test(item.id ?? "") || !short(item.title, 100) || !item.title.trim() ||
        !day(item.day) || typeof item.done !== "boolean") throw new TypeError("Invalid plan item");
      return {id: item.id, title: item.title, day: item.day, done: item.done};
    });
    if (new Set(items.map(item => item.id)).size !== items.length) throw new TypeError("Duplicate plan entry");
    return {exam: value.exam, examName: value.examName, items};
  }
  if (key === paperLogKey) {
    if (!Array.isArray(value) || value.length > 2000) throw new TypeError("Invalid papers");
    const papers = value.map(paper => {
      if (!map(paper) || !recordId.test(paper.id ?? "") || !short(paper.title, 100) || !paper.title.trim() ||
        !day(paper.day) || !inRange(paper.maximum, 1, 1000) || !inRange(paper.score, 0, paper.maximum) ||
        !inRange(paper.minutes, 1, 600)) throw new TypeError("Invalid paper");
      return {id: paper.id, title: paper.title, day: paper.day, maximum: paper.maximum, score: paper.score, minutes: paper.minutes};
    });
    if (new Set(papers.map(paper => paper.id)).size !== papers.length) throw new TypeError("Duplicate paper entry");
    return papers;
  }
  if (key === mockKey) return readMockBook(value, allTopics);
  if (key === activityKey) {
    if (!map(value) || Object.keys(value).length > 95) throw new TypeError("Invalid activity");
    return Object.fromEntries(Object.entries(value).map(([date, rows]) => {
      if (!day(date) || !map(rows)) throw new TypeError("Invalid day activity");
      return [date, Object.fromEntries(Object.entries(rows).map(([topic, row]) => {
        if (!topics.has(topic) || !map(row) || ![row.attempts, row.correct, row.durationMs, row.replays].every(integer)
          || row.correct > row.attempts || row.replays > row.attempts) throw new TypeError("Invalid topic activity");
        const result = {attempts: row.attempts, correct: row.correct, durationMs: row.durationMs, replays: row.replays};
        if (row.items !== undefined) {
          if (!map(row.items)) throw new TypeError("Invalid question history");
          result.items = Object.fromEntries(Object.entries(row.items).map(([ref, evidence]) => {
            const question = index.get(ref);
            if (!question || question.topic.id !== topic || evidence?.ref !== ref) throw new TypeError("Invalid question reference");
            const rec = readResponses({questions: [question.question]}, {[question.question.id]: evidence})[question.question.id];
            if (!rec) throw new TypeError("Invalid answer evidence");
            return [ref, {...rec, ref}];
          }));
        }
        return [topic, result];
      }))];
    }));
  }
  if (key === recentTaskKey) {
    if (!taskFromRoute(value, topics)) throw new TypeError("Invalid shortcut");
    return value;
  }
  if (key.startsWith(challengePrefix)) {
    if (!taskFromRoute(key.slice(challengePrefix.length), topics) || !challengeDate(value)) {
      throw new TypeError("Invalid timed challenge");
    }
    return {deadline: value.deadline};
  }
  const topic = key.startsWith(topicProgressPrefix) ? topics.get(key.slice(topicProgressPrefix.length))
    : key.startsWith(taskProgressPrefix) ? taskFromRoute(key.slice(taskProgressPrefix.length), topics) : null;
  if (!topic) return undefined;
  if (!map(value)) throw new TypeError("Invalid answers");
  const answers = readResponses(topic, value);
  if (Object.keys(answers).length !== Object.keys(value).length) throw new TypeError("Invalid answer");
  return answers;
}

const dataFor = allTopics => ({topics: new Map(allTopics.map(topic => [topic.id, topic])), allTopics, index: indexQuestions(allTopics)});
const known = key => key !== null && ([activityKey, favoritesKey, mockKey, paperLogKey, planKey,
  recentTaskKey, reviewStorageKey, studentKey, checkinKey].includes(key) || [challengePrefix, taskProgressPrefix, topicProgressPrefix].some(prefix => key.startsWith(prefix)));

export function exportBackup(allTopics, storage = localStorage) {
  const data = dataFor(allTopics);
  const records = {};
  const skipped = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!known(key)) continue;
    try {
      const value = verifyRecord(key, JSON.parse(storage.getItem(key)), data);
      if (value === undefined) skipped.push(key);
      else records[key] = value;
    } catch {skipped.push(key);}
  }
  return {backup: {format:"allen-study-backup",version:1,date:dateKey(),records:Object.entries(records)}, skipped};
}

export function parseBackup(text, allTopics) {
  if (new Blob([text]).size > backupLimit) throw new RangeError("Backup too large");
  const value = JSON.parse(text);
  if (value?.format !== "allen-study-backup" || value.version !== 1 || !day(value.date)) throw new TypeError("Invalid backup");
  const warnings = [];
  const result = normalizeRecords({}, dataFor(allTopics), value.records, warnings, true);
  if (warnings.length) throw new TypeError("Invalid backup record");
  return result;
}

const mergeList = (current, incoming) => [...new Map([...incoming, ...current].map(item => [item.id, item])).values()];

function mergeAnswerMaps(current, incoming) {
  const next = {...current};
  for (const [id, entry] of Object.entries(incoming)) {
    if (!next[id] || next[id].checkedAt < entry.checkedAt) next[id] = entry;
  }
  return next;
}

function mergeActivity(current, incoming) {
  const days = {...current};
  for (const [day, topics] of Object.entries(incoming)) {
    const rows = {...days[day]};
    for (const [id, row] of Object.entries(topics)) {
      const old = rows[id];
      const totals = !old || row.attempts > old.attempts ? row : old;
      rows[id] = {...totals, items: mergeAnswerMaps(old?.items ?? {}, row.items ?? {})};
    }
    days[day] = rows;
  }
  return Object.fromEntries(Object.entries(days).sort(([a],[b]) => b.localeCompare(a)).slice(0, 56));
}

function mergeMocks(current, incoming) {
  const resolved = mock => mock.active && mock.papers.find(row => row.id === mock.active)?.deadline <= Date.now()
    ? submitMock(mock, mock.active) : mock;
  current = resolved(current);
  if (incoming.active) incoming = submitMock(incoming, incoming.active);
  const papers = new Map(current.papers.map(paper => [paper.id, paper]));
  for (const paper of incoming.papers) {
    if (!papers.has(paper.id)) papers.set(paper.id, paper);
  }
  const ordered = [...papers.values()].sort((a,b) =>
    Number(b.id === current.active) - Number(a.id === current.active) || b.startedAt - a.startedAt);
  return {active: current.active, papers: ordered.slice(0, mockLimit)};
}

function combine(key, current, incoming) {
  if (current === undefined) {
    if (key === mockKey && incoming.active) return submitMock(incoming, incoming.active);
    return incoming;
  }
  if (key === reviewStorageKey) return mergeReviews(current, incoming);
  if (key === studentKey) return mergeStudentRecords(current, incoming);
  if (key === checkinKey) return mergeCheckins(current, incoming);
  if (key === favoritesKey) return [...new Set([...current, ...incoming])];
  if (key === paperLogKey) return mergeList(current, incoming).slice(0,2000);
  if (key === planKey) return {exam: current.exam || incoming.exam, examName: current.exam ? current.examName : incoming.examName,
    items: mergeList(current.items, incoming.items).slice(0,2000)};
  if (key === activityKey) return mergeActivity(current, incoming);
  if (key === mockKey) return mergeMocks(current, incoming);
  if (key === recentTaskKey || key.startsWith(challengePrefix)) return current;
  return mergeAnswerMaps(current, incoming);
}

export function restoreBackup(records, allTopics, storage = localStorage) {
  const data = dataFor(allTopics);
  const keys = Object.keys(records).sort();
  const apply = () => {
    const writes = new Map();
    for (const key of keys) {
      const previous = storage.getItem(key);
      const current = previous === null ? undefined : verifyRecord(key, JSON.parse(previous), data);
      const next = JSON.stringify(verifyRecord(key, combine(key, current, records[key]), data));
      if (previous !== next) writes.set(key, {previous, next});
    }
    const applied = [];
    try {
      for (const [key, {next}] of writes) {
        storage.setItem(key, next);
        applied.push(key);
      }
    } catch (error) {
      for (const key of applied.reverse()) {
        const previous = writes.get(key).previous;
        if (previous === null) storage.removeItem(key);
        else storage.setItem(key, previous);
      }
      throw error;
    }
    return applied.length;
  };
  const locks = globalThis.navigator?.locks;
  const changed = i => i === keys.length ? apply() : locks.request(keys[i], () => changed(i + 1));
  return locks ? changed(0) : Promise.resolve().then(apply);
}

function calendarDate(date) {return date.replaceAll("-", "");}

export function reminderCalendar(reviews, plan, now = new Date()) {
  const today = dateKey(now);
  const nextDay = value => {
    const later = new Date(value + "T00:00:00Z");
    later.setUTCDate(later.getUTCDate() + 1);
    return calendarDate(later.toISOString().slice(0,10));
  };
  const stamp = now.toISOString().replace(/\.\d+Z$/, "Z").replace(/[-:]/g, "");
  const safe = text => text.replace(/\\/g, "\\\\").replace(/[\r\n]+/g, "\\n").replace(/[;,]/g, "\\$&");
  const days = new Map();
  for (const note of reviews) {
    if (!note.next) continue;
    const day = note.next < today ? today : note.next;
    days.set(day,(days.get(day) ?? 0)+1);
  }
  const events = [...days.entries()].map(([date,count]) =>
    [date,"review-" + date,"Allen智学：复习 " + count + " 道错题"]);
  if (day(plan.exam) && plan.exam >= today) events.push([plan.exam,"exam-" + plan.exam,plan.examName || "我的考试"]);
  const fold = line => {
    const parts = [];
    let current = "", size = 0;
    const encoder = new TextEncoder();
    for (const character of line) {
      const bytes = encoder.encode(character).length;
      if (size + bytes > 75) {parts.push(current); current = " "; size = 1;}
      current += character; size += bytes;
    }
    return [...parts,current].join("\r\n");
  };
  return {count: events.length, text: ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//AllenEdu//Study reminders//ZH",
    ...events.flatMap(([date,id,text]) => ["BEGIN:VEVENT","UID:" + id + "@allenedu.github.io","DTSTAMP:" + stamp,
      "DTSTART;VALUE=DATE:" + calendarDate(date),"DTEND;VALUE=DATE:" + nextDay(date),"SUMMARY:" + safe(text),"END:VEVENT"]),
    "END:VCALENDAR",""].map(fold).join("\r\n")};
}
