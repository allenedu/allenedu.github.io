import {answerStatus, readResponses} from "./practice-state.mjs?v=4";
import {dateKey, isDue, reasons} from "./study-state.mjs?v=2";

const priorities = {due: 0, missed: 1, assisted: 2, unseen: 3, correct: 4};
const labels = {due: "已到复习日期", missed: "最近答错或跳过", assisted: "上次借助提示", unseen: "暂无作答记录", correct: "最近独立做对"};

export function indexQuestions(topics) {
  return new Map(topics.flatMap(topic => topic.questions.map(question =>
    [topic.id + "/" + question.id, {topic, question}])));
}

export function makeDiagnosis(topics, savedTopics, reviews, extraEvidence = [], today = dateKey()) {
  const index = indexQuestions(topics);
  const evidence = new Map();
  for (const topic of topics) {
    for (const [id, response] of Object.entries(readResponses(topic, savedTopics.get(topic.id)))) {
      evidence.set(topic.id + "/" + id, response);
    }
  }
  for (const record of extraEvidence) {
    const question = index.get(record.ref)?.question;
    if (!question || !Number.isSafeInteger(record.checkedAt) || answerStatus(question, record.answer) === "invalid") continue;
    if (!evidence.has(record.ref) || record.checkedAt > evidence.get(record.ref).checkedAt) {
      evidence.set(record.ref, record);
    }
  }
  const reviewByRef = new Map(reviews.filter(note => note.source)
    .map(note => [note.source.topic + "/" + note.source.question, note]));
  const results = [];
  for (const [ref, {topic, question}] of index) {
    const last = evidence.get(ref);
    const review = reviewByRef.get(ref);
    const due = review && isDue(review, today);
    const masteryIsNewer = review?.next === null && (!last || review.updatedAt >= last.checkedAt);
    const outcome = masteryIsNewer ? "correct" : !last ? "unseen"
      : answerStatus(question, last.answer) !== "correct" ? "missed" : last.hint ? "assisted" : "correct";
    const status = due ? "due" : outcome;
    const explanation = due ? "已到复习日期" + (review.reason === "other" ? "" : " · " + reasons[review.reason])
      : masteryIsNewer ? "错题本已标为掌握" : labels[outcome];
    results.push({ref, topic, question, review, status, outcome, explanation, known: Boolean(last) || masteryIsNewer});
  }
  return results.sort((a, b) => priorities[a.status] - priorities[b.status]
    || (a.status === "due" && b.status === "due" ? a.review.next.localeCompare(b.review.next) : 0));
}

export function selectAdaptive(rows, count, subject = "") {
  const pending = rows.filter(row => !subject || row.topic.subject === subject);
  const result = [];
  for (const priority of Object.keys(priorities)) {
    const groups = new Map();
    for (const row of pending) {
      if (row.status !== priority) continue;
      if (!groups.has(row.topic.id)) groups.set(row.topic.id, []);
      groups.get(row.topic.id).push(row.ref);
    }
    while (result.length < count && groups.size) {
      for (const [id, refs] of groups) {
        result.push(refs.shift());
        if (!refs.length) groups.delete(id);
        if (result.length === count) break;
      }
    }
  }
  return result;
}

export function examTopics(topics, subject = "", course = "") {
  return topics.filter(topic => (!subject || topic.subject === subject) && (!course || topic.course === course));
}

export function buildExam(rows, count, random = Math.random) {
  const groups = new Map();
  for (const row of rows) {
    if (!groups.has(row.topic.id)) groups.set(row.topic.id, []);
    groups.get(row.topic.id).push(row.ref);
  }
  const queue = [...groups.values()];
  for (let i = queue.length - 1; i > 0; i--) {
    const position = Math.floor(random() * (i + 1));
    [queue[position], queue[i]] = [queue[i], queue[position]];
  }
  const result = [];
  while (queue.length && result.length < count) {
    const group = queue.shift();
    result.push(group.shift());
    if (group.length) queue.push(group);
  }
  return result;
}

export function topicDiagnosis(rows, topics) {
  const groups = new Map(topics.map(topic => [topic.id, {
    topic, total: 0, seen: 0, independent: 0, wrong: 0, assisted: 0, due: 0, path: [], reasons: {}
  }]));
  for (const row of rows) {
    const data = groups.get(row.topic.id);
    if (!data) continue;
    data.total++;
    data.seen += Number(row.known);
    data.independent += Number(row.known && row.outcome === "correct");
    data.wrong += Number(row.outcome === "missed");
    data.assisted += Number(row.outcome === "assisted");
    data.due += Number(row.status === "due");
    if (row.status !== "correct" && data.path.length < 3) data.path.push(row);
    if ((row.status === "due" || row.outcome === "missed") && row.review) {
      const reason = row.review.reason;
      data.reasons[reason] = (data.reasons[reason] ?? 0) + 1;
    }
  }
  return [...groups.values()].sort((a,b) => b.due - a.due || b.wrong + b.assisted - a.wrong - a.assisted ||
    Number(!a.seen) - Number(!b.seen));
}

export function currentStreak(week, today, yesterday) {
  const latest = week.findIndex(({day,active}) => day === today && active);
  let index = latest >= 0 ? latest : week.findIndex(({day}) => day === yesterday);
  let days = 0;
  while (index >= 0 && week[index].active) {
    days++;
    index--;
  }
  return days;
}
