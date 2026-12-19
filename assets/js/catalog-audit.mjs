import {practiceProblems, questionMathSegments} from "./catalog-content.mjs";

export const batchLimit = 512000;
const shape = x => x !== null && typeof x === "object" && !Array.isArray(x);
const fields = ["id","skill","en","zh","options","answer","hint","solution","fix","unit","tolerance","graph","image","variant"];
const scoreFields = ["options","answer","unit","tolerance","graph","image"];
const promptFields = ["skill","en","zh","variant",...scoreFields];
const explanationFields = ["hint","solution","fix"];
const prompt = value => value.normalize("NFKC").toLowerCase().replace(/\s+/gu, "").replace(/[.!?。？！]+$/u,"");
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);

function answerKey(question) {
  return question.options ? "choice:" + prompt(question.options[question.answer]) : "value:" + question.answer;
}

export function duplicateQuestions(topics) {
  const seen = new Map();
  const issues = new Map();
  for (const topic of topics) {
    for (const question of topic.questions) {
      const ref = topic.id + "/" + question.id;
      for (const [lang, line] of [["en",question.en],["zh",question.zh]]) {
        const key = lang + ":" + prompt(line);
        if (!seen.has(key)) {seen.set(key,{ref,question}); continue;}
        const prior = seen.get(key);
        const conflict = answerKey(prior.question) !== answerKey(question);
        const issue = {ref, other:prior.ref, conflict};
        issues.set(prior.ref + "/" + ref, issue);
      }
    }
  }
  return [...issues.values()];
}

export function questionFormulas(question) {
  return [...new Set([question.en,question.zh,question.hint,question.solution,question.fix,
    question.graph?.description,...(question.options ?? [])].filter(value => typeof value === "string")
    .flatMap(value => questionMathSegments(value).filter(part => part.math).map(part => part.text)))];
}

export function prepareBatch(topics, batch, baseVersion, releaseDay) {
  if (!shape(batch) || batch.format !== "allen-catalog-changes" || batch.version !== 1 ||
    batch.baseVersion !== baseVersion || !Array.isArray(batch.items) || batch.items.length < 1 ||
    batch.items.length > 50) throw new Error("请选择当前题库版本的批量模板，每批 1 至 50 道题。");
  const additions = new Map(topics.map(topic => [topic.id, new Map()]));
  const changes = [];
  for (const item of batch.items) {
    if (!shape(item) || !shape(item.question) || !additions.has(item.topic) || typeof item.note !== "string" ||
      !item.note.trim() || item.note.length > 240 || !["add","edit"].includes(item.operation) ||
      Object.keys(item.question).some(name => !fields.includes(name))) {
      throw new Error("每条变更需有已有专题 ID、题目、操作和简短更改缘由。");
    }
    const topic = topics.find(candidate => candidate.id === item.topic);
    const before = topic.questions.find(question => question.id === item.question.id);
    const group = additions.get(topic.id);
    const ref = topic.id + "/" + item.question.id;
    if (group.has(item.question.id)) throw new Error(ref + " 在本批内重复。");
    if (item.operation === "add" && before || item.operation === "edit" && !before) {
      throw new Error(ref + " 的新增或编辑操作与当前题库不一致。");
    }
    if (before && scoreFields.some(field => !same(item.question[field],before[field]))) {
      throw new Error(ref + " 的评分字段或图示有变化。请用新 ID 新增，并保留旧题。");
    }
    if (before && fields.every(field => same(item.question[field],before[field]))) {
      throw new Error(ref + " 没有实际变更。");
    }
    group.set(item.question.id, {question:item.question, existed:!!before});
    const explanationChanged = !before ||
      explanationFields.some(field => !same(item.question[field],before[field]));
    const promptChanged = !before ||
      promptFields.some(field => !same(item.question[field],before[field]));
    changes.push({ref, operation:item.operation, note:item.note.trim(), promptChanged, explanationChanged,
      feedback: typeof item.feedback === "string" && /^[a-zA-Z0-9-]{1,48}$/.test(item.feedback) ? item.feedback : undefined});
  }
  const next = topics.map(topic => {
    const group = additions.get(topic.id);
    return {...topic, questions:[...topic.questions.map(question=>group.get(question.id)?.question ?? question),
      ...[...group.values()].filter(item=>!item.existed).map(item=>item.question)]};
  });
  const problems = practiceProblems(next);
  if (problems.length) throw new Error(problems.slice(0,7).join("；"));
  const touched = new Set(changes.map(entry=>entry.ref));
  const duplicates = duplicateQuestions(next).filter(issue=>touched.has(issue.ref) || touched.has(issue.other));
  if (duplicates.length) {
    throw new Error(duplicates.slice(0,7).map(({ref,other,conflict}) => ref + " 与 " + other +
      (conflict ? " 题面重复且答案冲突" : " 题面重复")).join("；"));
  }
  return {topics:next, log:{format:"allen-content-review",version:1,date:releaseDay,baseVersion, changes},
    changed:[...additions.values()].flatMap(group=>[...group.values()].map(row=>row.question))};
}

function revisionFor(question, selected) {
  if (!question) return Promise.resolve(null);
  const contents = new TextEncoder().encode(JSON.stringify(selected.map(field=>question[field] ?? null)));
  return crypto.subtle.digest("SHA-256",contents).then(hash=>
    Array.from(new Uint8Array(hash),byte=>byte.toString(16).padStart(2,"0")).join(""));
}

export async function revisionsFor(log, before, after) {
  const index = topics=>new Map(topics.flatMap(topic=>topic.questions.map(question=>[topic.id+"/"+question.id,question])));
  const old = index(before);
  const current = index(after);
  const changes = await Promise.all(log.changes.map(async entry=>{
    const [promptBefore,promptAfter,explanationBefore,explanationAfter] = await Promise.all([
      revisionFor(old.get(entry.ref),promptFields),revisionFor(current.get(entry.ref),promptFields),
      revisionFor(old.get(entry.ref),explanationFields),revisionFor(current.get(entry.ref),explanationFields)
    ]);
    return {...entry,revisions:{promptBefore,promptAfter,explanationBefore,explanationAfter}};
  }));
  return {...log,changes};
}
