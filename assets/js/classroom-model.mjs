import {answerStatus} from "./practice-state.mjs?v=4";
import {csvCell, dayDistance} from "./learning-progress.mjs?v=2";
import {reasons} from "./study-state.mjs?v=2";

export const teacherKey = "allen-classroom-teacher-v1";
export const studentKey = "allen-classroom-student-v1";
export const maxAssignments = 15;
export const maxQuestions = 15;
export const maxStudents = 80;
export const classFileLimit = 2000000;
export const classBackupLimit = 6000000;
const maxStudentRecords = 24;
const idPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const refPattern = /^[a-z0-9-]{1,50}\/[a-z0-9-]{1,50}$/;
const codePattern = /^[A-Z0-9][A-Z0-9-]{1,15}$/;
const own = (value, key) => Object.hasOwn(value, key);
const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
const text = (value, max) => typeof value === "string" && value.trim().length > 0 && value.length <= max;
const timestamp = value => Number.isSafeInteger(value) && value > 0 && value <= 8640000000000000;
const day = value => typeof value === "string" && Number.isFinite(dayDistance(value, value));
const validId = value => typeof value === "string" && idPattern.test(value);
const validRef = value => typeof value === "string" && refPattern.test(value);
const code = value => typeof value === "string" ? value.trim().toUpperCase() : "";

export function parseRoster(input) {
  if (typeof input !== "string" || input.length > 2800) throw new Error("名单过长。");
  const entries = input.split(/\r?\n/).filter(line => line.trim()).flatMap(line => {
    const parts = line.split(/[|｜]/);
    if (parts.length !== 2 || !text(parts[0], 36) || !parts[1].trim()) {
      throw new Error("每行请使用「班级 | 编号 编号」格式。");
    }
    return parts[1].trim().split(/[\s,，]+/).map(student => ({group: parts[0].trim(), code: code(student)}));
  });
  return validateRoster(entries);
}

function validateRoster(entries) {
  if (!Array.isArray(entries) || !entries.length || entries.length > maxStudents ||
    entries.some(row => !object(row) || !text(row.group, 36) || typeof row.code !== "string" || !codePattern.test(row.code))) {
    throw new Error("请提供 1 至 80 个匿名编号。编号只能包含 2 至 16 位字母、数字或连字符。");
  }
  if (new Set(entries.map(row => row.code)).size !== entries.length) throw new Error("同一份作业的学生编号必须唯一。");
  return entries.map(({group,code}) => ({group,code}));
}

async function questionStamp(question) {
  const values = [question.en, question.zh, question.options ?? null, question.answer,
    question.tolerance ?? null, question.unit ?? null, question.graph ?? null, question.image ?? null];
  const bytes = new TextEncoder().encode(JSON.stringify(values));
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(hash)].map(value => value.toString(16).padStart(2, "0")).join("");
}

function validateAssignment(value) {
  if (!object(value) || value.format !== "allen-class-assignment" || value.version !== 1 || !validId(value.id)
    || !text(value.title, 96) || !day(value.due) || !Array.isArray(value.items) || !value.items.length ||
    value.items.length > maxQuestions || value.items.some(item => !object(item) || !validRef(item.ref) ||
      typeof item.stamp !== "string" || !/^[0-9a-f]{64}$/.test(item.stamp)) ||
    new Set(value.items.map(item => item.ref)).size !== value.items.length) throw new Error("作业文件格式无效。");
  return {format: value.format, version: 1, id: value.id, title: value.title, due: value.due,
    items: value.items.map(({ref,stamp}) => ({ref,stamp}))};
}

export async function createAssignment({id, title, due, refs, roster}, index) {
  if (!Array.isArray(refs) || !refs.length || refs.length > maxQuestions || new Set(refs).size !== refs.length ||
    !refs.every(ref => index.has(ref))) throw new Error("请选择 1 至 15 道不同的入库题目。");
  const students = validateRoster(roster);
  const items = await Promise.all(refs.map(async ref => ({ref, stamp: await questionStamp(index.get(ref).question)})));
  const assignment = validateAssignment({format: "allen-class-assignment", version: 1, id, title, due, items});
  const keys = refs.map(ref => {
    const {topic,question} = index.get(ref);
    return {ref, label: (topic.title + " · " + question.skill).slice(0, 120), answer: question.answer,
      optionCount: question.options?.length ?? 0, tolerance: question.tolerance ?? 1e-10};
  });
  return validateClass({assignment, roster: students, keys, submissions: []});
}

export async function openAssignment(raw, index) {
  const assignment = validateAssignment(raw);
  const isCurrent = await Promise.all(assignment.items.map(async ({ref,stamp}) =>
    index.has(ref) && await questionStamp(index.get(ref).question) === stamp));
  if (isCurrent.includes(false)) throw new Error("这份作业使用的题面或答案已更新。请向老师索取新版作业文件。");
  return assignment;
}

function readAnswerMap(input, refs) {
  if (!object(input) || Object.keys(input).length > refs.length) throw new Error("作答记录格式无效。");
  const allowed = new Set(refs);
  const answers = {};
  for (const [ref, answer] of Object.entries(input)) {
    if (!allowed.has(ref) || !(typeof answer === "string" && answer.length <= 48 ||
      Number.isInteger(answer) && answer >= 0 && answer < 10)) throw new Error("作答记录含无效题目或答案。");
    answers[ref] = answer;
  }
  return answers;
}

function readCauses(input, refs) {
  if (!object(input) || Object.keys(input).length > refs.length) throw new Error("错因记录格式无效。");
  const causes = {};
  for (const [ref, cause] of Object.entries(input)) {
    if (!refs.includes(ref) || typeof cause !== "string" || !own(reasons, cause)) throw new Error("错因记录无效。");
    causes[ref] = cause;
  }
  return causes;
}

function gradeQuestion(key, answer) {
  const question = key.optionCount ? {answer: key.answer, options: {length: key.optionCount}}
    : {answer: key.answer, tolerance: key.tolerance};
  return answerStatus(question, answer);
}

function readSubmission(value, assignment, keys) {
  const refs = assignment.items.map(item => item.ref);
  if (!object(value) || value.format !== "allen-class-submission" || value.version !== 1 ||
    value.assignmentId !== assignment.id || typeof value.code !== "string" || !codePattern.test(value.code) ||
    !timestamp(value.submittedAt) || !day(value.submittedDay) || !timestamp(value.updatedAt) ||
    value.updatedAt < value.submittedAt) throw new Error("提交文件与这份作业不匹配，或格式无效。");
  const answers = readAnswerMap(value.answers, refs);
  const causes = readCauses(value.causes, refs);
  for (const key of keys) {
    const result = gradeQuestion(key, answers[key.ref]);
    if (own(answers, key.ref) && result === "invalid") throw new Error("提交中有未能识别的答案。");
    if (own(causes, key.ref) && result !== "incorrect") throw new Error("错因只适用于答错的题目。");
  }
  return {format: value.format, version: 1, assignmentId: assignment.id, code: value.code,
    submittedAt: value.submittedAt, submittedDay: value.submittedDay, updatedAt: value.updatedAt, answers, causes};
}

function validateClass(value) {
  if (!object(value)) throw new Error("教师作业记录无法读取。");
  const assignment = validateAssignment(value.assignment);
  const roster = validateRoster(value.roster);
  if (!Array.isArray(value.keys) || value.keys.length !== assignment.items.length) throw new Error("缺少作业评分规则。");
  const keys = value.keys.map((key, i) => {
    if (!object(key) || key.ref !== assignment.items[i].ref || !text(key.label, 120) ||
      !Number.isInteger(key.optionCount) || key.optionCount < 0 || key.optionCount > 10 ||
      !Number.isFinite(key.answer) || !Number.isFinite(key.tolerance) || key.tolerance < 0 ||
      key.optionCount > 0 && (!Number.isInteger(key.answer) || key.answer < 0 || key.answer >= key.optionCount)) {
      throw new Error("作业评分规则无效。");
    }
    const {ref,label,answer,optionCount,tolerance} = key;
    return {ref,label,answer,optionCount,tolerance};
  });
  if (!Array.isArray(value.submissions) || value.submissions.length > roster.length) throw new Error("班级提交记录无效。");
  const submissions = value.submissions.map(row => readSubmission(row, assignment, keys));
  const codes = new Set(roster.map(row => row.code));
  if (new Set(submissions.map(row => row.code)).size !== submissions.length ||
    submissions.some(row => !codes.has(row.code))) throw new Error("提交含重复或未知编号。");
  let classified;
  if (value.classified !== undefined) {
    if (!object(value.classified) || Object.entries(value.classified).some(([code,marked]) =>
      marked !== true || !submissions.some(row=>row.code===code))) throw new Error("复核记录无效。");
    classified = {...value.classified};
  }
  return classified ? {assignment, roster, keys, submissions, classified} : {assignment, roster, keys, submissions};
}

export function readTeacher(value) {
  if (!Array.isArray(value) || value.length > maxAssignments) throw new Error("教师台记录无法读取。");
  const records = value.map(validateClass);
  if (new Set(records.map(row => row.assignment.id)).size !== records.length) throw new Error("存在重复作业。");
  return records;
}

export function addSubmission(record, raw) {
  const candidate = readSubmission(raw, record.assignment, record.keys);
  if (!record.roster.some(row => row.code === candidate.code)) throw new Error("提交中的匿名编号不在这份作业的名单中。");
  const old = record.submissions.find(row => row.code === candidate.code);
  if (!old) return {record: {...record, submissions: [...record.submissions, candidate]}, action: "new"};
  const sameAnswers = record.assignment.items.every(({ref}) => old.answers[ref] === candidate.answers[ref]);
  if (!sameAnswers || old.submittedAt !== candidate.submittedAt || old.submittedDay !== candidate.submittedDay) {
    return {record, action: "conflict"};
  }
  if (candidate.updatedAt <= old.updatedAt) return {record, action: "duplicate"};
  const updated = {...record, submissions:record.submissions.map(row=>row.code===candidate.code ? candidate : row)};
  if (updated.classified?.[candidate.code]) {
    const classified = {...updated.classified};
    delete classified[candidate.code];
    updated.classified = classified;
  }
  return {record:updated,action:"updated"};
}

export function mergeTeacherBackup(current, input) {
  if (!object(input) || input.format !== "allen-classroom-backup" || input.version !== 1) throw new Error("请选择教师台导出的备份。");
  const result = new Map(current.map(row => [row.assignment.id, row]));
  for (const row of readTeacher(input.records)) {
    const id = row.assignment.id;
    const old = result.get(id);
    if (!old) result.set(id, row);
    else {
      const stable = ({assignment,roster,keys}) => JSON.stringify({assignment,roster,keys});
      if (stable(old) !== stable(row)) throw new Error("同一作业的设置有冲突。本机数据已保留。");
      let merged = old;
      for (const entry of row.submissions) {
        const candidate = addSubmission(merged, entry);
        if (candidate.action === "conflict") throw new Error("同一编号有两份不同的作答。本机数据已保留。");
        merged = candidate.record;
      }
      const classified = {...merged.classified};
      for (const [code, checked] of Object.entries(row.classified ?? {})) {
        const imported = row.submissions.find(answer=>answer.code===code);
        const saved = merged.submissions.find(answer=>answer.code===code);
        if (checked && imported?.updatedAt === saved?.updatedAt) classified[code] = true;
      }
      result.set(id,Object.keys(classified).length ? {...merged,classified} : merged);
    }
  }
  if (result.size > maxAssignments) throw new Error("导入后会超过 15 份作业。请先备份并移除已归档作业。");
  return [...result.values()];
}

export function readStudent(value) {
  if (!Array.isArray(value) || value.length > maxStudentRecords) throw new Error("作答记录无法读取。");
  const records = value.map(row => {
    if (!object(row) || !object(row.assignment) || typeof row.code !== "string" || !codePattern.test(row.code) ||
      !timestamp(row.updatedAt) || !(row.submittedAt === null ? row.submittedDay === null :
        timestamp(row.submittedAt) && day(row.submittedDay) && row.updatedAt >= row.submittedAt)) {
      throw new Error("作答记录格式无效。");
    }
    const assignment = validateAssignment(row.assignment);
    const refs = assignment.items.map(item => item.ref);
    return {assignment, code: row.code, updatedAt: row.updatedAt, submittedAt: row.submittedAt,
      submittedDay: row.submittedDay, answers: readAnswerMap(row.answers, refs), causes: readCauses(row.causes, refs)};
  });
  const ids = records.map(row => row.assignment.id + "/" + row.code);
  if (new Set(ids).size !== ids.length) throw new Error("存在重复的作答记录。");
  return records;
}

export function studentRecord(assignment, studentCode, now = Date.now()) {
  const normalized = code(studentCode);
  if (!codePattern.test(normalized)) throw new Error("请输入老师发给你的匿名编号。");
  return {assignment, code: normalized, updatedAt: now, submittedAt: null, submittedDay: null, answers: {}, causes: {}};
}

export function storeStudent(records, record) {
  const match = records.findIndex(row => row.assignment.id === record.assignment.id && row.code === record.code);
  if (match < 0 && records.length >= maxStudentRecords) throw new Error("本浏览器已有 24 份作业记录，请先下载并移除旧记录。");
  return match < 0 ? [record, ...records] : records.map((row, i) => i === match ? record : row);
}

export function mergeStudentRecords(current, incoming) {
  const result = new Map(current.map(row => [row.assignment.id + "/" + row.code, row]));
  for (const row of incoming) {
    const id = row.assignment.id + "/" + row.code;
    const old = result.get(id);
    if (!old) {
      result.set(id, row);
      continue;
    }
    if (JSON.stringify(old.assignment) !== JSON.stringify(row.assignment)) {
      throw new Error("学生作业版本有冲突，本机数据已保留。");
    }
    if (old.submittedAt && row.submittedAt) {
      const sameAnswers = row.assignment.items.every(({ref}) => old.answers[ref] === row.answers[ref]);
      if (!sameAnswers || old.submittedAt !== row.submittedAt || old.submittedDay !== row.submittedDay) {
        throw new Error("学生答卷有冲突，本机数据已保留。");
      }
    }
    const useIncoming = !old.submittedAt ? row.submittedAt || row.updatedAt > old.updatedAt
      : row.submittedAt && row.updatedAt > old.updatedAt;
    if (useIncoming) result.set(id, row);
  }
  if (result.size > maxStudentRecords) throw new Error("合并后会超过 24 份本机作业。请先备份并移除旧作业。");
  return [...result.values()];
}

export function submissionFile(record) {
  if (!record.submittedAt) throw new Error("请先提交作答。");
  const {code,submittedAt,submittedDay,updatedAt,answers,causes} = record;
  return {format: "allen-class-submission", version: 1, assignmentId: record.assignment.id, code,
    submittedAt, submittedDay, updatedAt, answers, causes};
}

const totals = () => ({assigned: 0, submitted: 0, onTime: 0, correct: 0, possible: 0, blank: 0,
  wrong: 0, causes: Object.fromEntries([...Object.keys(reasons), "unmarked"].map(key => [key,0]))});

function addCounts(target, student) {
  target.assigned++;
  if (!student.submission) return;
  target.submitted++;
  target.onTime += Number(!student.late);
  target.correct += student.correct;
  target.possible += student.items.length;
  for (const {result,cause} of student.items) {
    target.blank += Number(result === "unanswered");
    if (result === "incorrect") {
      target.wrong++;
      target.causes[cause]++;
    }
  }
}

export function classReport(record) {
  const overview = totals();
  const groups = new Map();
  const questions = record.keys.map(key => ({label: key.label, correct: 0, wrong: 0, blank: 0}));
  const submissions = new Map(record.submissions.map(row => [row.code,row]));
  const students = record.roster.map(({group,code}) => {
    const submission = submissions.get(code);
    const items = submission ? record.keys.map((key,i) => {
      const raw = gradeQuestion(key, submission.answers[key.ref]);
      const result = raw === "invalid" ? "unanswered" : raw;
      questions[i][result === "incorrect" ? "wrong" : result === "unanswered" ? "blank" : "correct"]++;
      return {result, cause: submission.causes[key.ref] ?? "unmarked"};
    }) : [];
    const student = {group, code, submission, items, correct: items.filter(item => item.result === "correct").length,
      late: Boolean(submission && submission.submittedDay > record.assignment.due)};
    if (!groups.has(group)) groups.set(group, totals());
    addCounts(groups.get(group), student);
    addCounts(overview, student);
    return student;
  });
  return {overview, groups, students, questions};
}

export function gradesCSV(report, maxScore) {
  const header = ["班级","匿名编号","状态","得分","满分","提交日期","错因"];
  const rows = report.students.map(student => [
    student.group, student.code, student.submission ? student.late ? "逾期" : "按时" : "未导入",
    student.submission ? student.correct : "", maxScore, student.submission?.submittedDay ?? "",
    student.items.filter(item => item.result === "incorrect").map(item => reasons[item.cause] ?? "未标注").join("；")
  ]);
  return "\uFEFF" + [header, ...rows].map(row => row.map(csvCell).join(",")).join("\r\n");
}
