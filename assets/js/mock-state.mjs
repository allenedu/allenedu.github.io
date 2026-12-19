import {answerStatus} from "./practice-state.mjs?v=4";
import {indexQuestions} from "./adaptive-study.mjs";
import {changeStored, readLocal} from "./learning-progress.mjs?v=2";

export const mockKey = "allen-mock-exams-v1";
export const mockLimit = 20;
const idPattern = /^[a-z0-9-]{12,64}$/;
const empty = {active: null, papers: []};
const maxDuration = 45 * 60000;

function checkPaper(paper, index) {
  if (!paper || !idPattern.test(paper.id ?? "") ||
    !Number.isSafeInteger(paper.startedAt) || paper.startedAt <= 0 ||
    !Number.isSafeInteger(paper.deadline) || paper.deadline <= paper.startedAt ||
    paper.deadline - paper.startedAt > maxDuration ||
    (paper.finishedAt !== null && (!Number.isSafeInteger(paper.finishedAt) ||
      paper.finishedAt < paper.startedAt || paper.finishedAt > paper.deadline)) ||
    !Array.isArray(paper.refs) || paper.refs.length < 1 || paper.refs.length > 15 ||
    new Set(paper.refs).size !== paper.refs.length || !paper.refs.every(ref => index.has(ref)) ||
    !paper.answers || typeof paper.answers !== "object" || Array.isArray(paper.answers)) return null;

  const answers = {};
  for (const ref of paper.refs) {
    const value = paper.answers[ref];
    const question = index.get(ref).question;
    if (typeof value === "string" && !question.options && value.length <= 48) answers[ref] = value;
    if (Number.isInteger(value) && question.options && answerStatus(question, value) !== "invalid") answers[ref] = value;
  }
  const position = Number.isInteger(paper.position) && paper.position >= 0 && paper.position < paper.refs.length ? paper.position : 0;
  return {id: paper.id, refs: paper.refs, startedAt: paper.startedAt, deadline: paper.deadline,
    finishedAt: paper.finishedAt, position, answers};
}

export function readMockBook(value, topics) {
  if (value == null) return empty;
  if (!value || !Array.isArray(value.papers) || value.papers.length > mockLimit ||
    new Set(value.papers.map(paper => paper?.id)).size !== value.papers.length) throw new TypeError("Invalid mock exams");
  const index = indexQuestions(topics);
  const papers = value.papers.map(paper => checkPaper(paper, index));
  if (papers.includes(null)) throw new TypeError("Invalid mock exam");
  const inProgress = papers.filter(paper => paper.finishedAt === null);
  if (inProgress.length > 1 || (inProgress[0]?.id ?? null) !== value.active) throw new TypeError("Invalid active exam");
  return {active: value.active, papers};
}

export function loadMocks(topics) {
  return readMockBook(readLocal(mockKey, null), topics);
}

export function changeMocks(topics, edit) {
  return changeStored(mockKey, null, previous => readMockBook(edit(readMockBook(previous, topics)), topics));
}

export function createMock(book, {id, refs, minutes}, now = Date.now()) {
  if (book.active) throw new Error("Finish the current exam first");
  if (!Array.isArray(refs) || !refs.length || refs.length > 15 || !Number.isInteger(minutes) || minutes < 3 || minutes > 45) {
    throw new TypeError("Invalid exam settings");
  }
  return {active: id, papers: [{id, refs, startedAt: now, deadline: now + minutes * 60000,
    answers: {}, position: 0, finishedAt: null}, ...book.papers].slice(0, mockLimit)};
}

export function changeMock(book, id, edit, now = Date.now()) {
  if (book.active !== id) return book;
  const paper = book.papers.find(item => item.id === id);
  if (!paper || paper.finishedAt !== null) return book;
  const next = now >= paper.deadline ? {...paper, finishedAt: paper.deadline} : edit(paper, now);
  return {...book, active: next.finishedAt === null ? id : null,
    papers: book.papers.map(item => item.id === id ? next : item)};
}

export function submitMock(book, id, now = Date.now()) {
  return changeMock(book, id, (paper, time) => ({...paper, finishedAt: Math.max(paper.startedAt, time)}), now);
}

export function scoreMock(paper, index) {
  let correct = 0, answered = 0;
  const items = paper.refs.map(ref => {
    const {topic, question} = index.get(ref);
    const answer = paper.answers[ref];
    const type = answerStatus(question, answer);
    const result = type === "invalid" ? "unanswered" : type;
    correct += Number(result === "correct");
    answered += Number(result !== "unanswered");
    return {ref, topic, question, result, answer};
  });
  return {score: correct, total: items.length, answered, items};
}

export function mockEvidence(book, index) {
  return book.papers.filter(paper => paper.finishedAt !== null)
    .flatMap(paper => scoreMock(paper, index).items.map(item => ({
      ref: item.ref, answer: item.result === "unanswered" ? null : item.answer,
      checkedAt: paper.finishedAt, hint: false
    })));
}
