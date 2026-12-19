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
