import test from "node:test";
import assert from "node:assert/strict";
import {indexQuestions, makeDiagnosis, buildExam, examTopics, topicDiagnosis, currentStreak} from "../assets/js/adaptive-study.mjs";
import {studyPath} from "../assets/js/study-path.mjs";
import {addSubmission, classReport, createAssignment, gradesCSV, mergeStudentRecords, mergeTeacherBackup,
  openAssignment, parseRoster, readStudent, studentKey, studentRecord, submissionFile} from "../assets/js/classroom-model.mjs";
import {parseBackup, restoreBackup} from "../assets/js/study-backup.mjs";
import {paperProblems, practiceProblems, questionMathSegments, questionProblems} from "../assets/js/catalog-content.mjs";
import {rollup} from "../assets/js/site-diagnostics.mjs";

const id = "12345678-c2e1-1234-b000-123456789000";
const now = Date.parse("2026-12-20T17:00:00Z");
const question = {id:"sum", skill:"Addition", en:"Find $2+3$.", zh:"算 $2+3$。", hint:"Add.", solution:"It is $5$.", fix:"Count.",
  answer:0, options:["5","6","7"]};
const frac = {...question, id:"fraction", skill:"Fractions", answer:.5, options:undefined};
const base = [{id:"arith", title:"Arithmetic", course:"Math", subject:"math", questions:[question,frac]},
  {id:"geom", title:"Geometry", course:"Math", subject:"math", questions:[{...question, id:"area"}]},
  {id:"physics", title:"Mechanics", course:"Physics", subject:"physics", questions:[{...question, id:"motion"}]}];
const index = indexQuestions(base);
const refs = ["arith/sum","arith/fraction"];
const due = "2026-12-20";
const assign = () => createAssignment({id,title:"Practice", due, refs, roster:parseRoster("=班 | a-01 a-02\n乙班 | b01")}, index);
const answer = (assignment, code, answers, causes = {}, submittedDay = due) =>
  submissionFile({...studentRecord(assignment, code, now), submittedAt:now, submittedDay, answers, causes});

test("teacher files contain only the assignment; scoring edits make a student open a new version", async () => {
  const saved = await assign();
  assert.equal(saved.roster.length, 3);
  assert.ok(saved.assignment.items.every(item => item.stamp.length === 64));
  assert.ok(!JSON.stringify(saved.assignment).includes("A-01"));
  assert.ok(!JSON.stringify(saved.assignment).includes('"answer"'));
  assert.deepEqual(await openAssignment(saved.assignment,index),saved.assignment);
  const changed = structuredClone(base);
  changed[0].questions[0].answer = 1;
  await assert.rejects(openAssignment(saved.assignment,indexQuestions(changed)),/已更新/);
  changed[0].questions[0].answer = 0;
  changed[0].questions[0].solution = "New explanation";
  assert.deepEqual(await openAssignment(saved.assignment,indexQuestions(changed)),saved.assignment);
  assert.throws(() => parseRoster("甲 | xy\n乙 | XY"), /唯一/);
  assert.throws(() => parseRoster("甲 | hello@example.com"), /匿名编号/);
});

test("teacher recomputes marks and reports completion, late dates, per-item accuracy and reasons", async () => {
  let saved = await assign();
  const first = answer(saved.assignment,"A-01",{"arith/sum":1,"arith/fraction":"1/2"},{"arith/sum":"reading"});
  const second = answer(saved.assignment,"B01",{"arith/sum":0},{}, "2026-12-21");
  saved = addSubmission(saved,{...first,score:200}).record;
  saved = addSubmission(saved,second).record;
  assert.throws(() => addSubmission(saved,{...first,code:"OUT"}),/不在/);
  assert.throws(() => addSubmission(saved,{...first,causes:{"arith/fraction":"reading"}}),/只适用于/);
  assert.throws(() => addSubmission(saved,{...first,answers:{"arith/fraction":"1/0"},causes:{}}),/未能识别/);
  const result = classReport(saved);
  assert.equal(result.overview.submitted,2);
  assert.equal(result.overview.assigned,3);
  assert.equal(result.overview.correct,2);
  assert.equal(result.overview.possible,4);
  assert.equal(result.overview.onTime,1);
  assert.equal(result.overview.blank,1);
  assert.equal(result.overview.causes.reading,1);
  assert.equal(result.questions[1].blank,1);
  assert.equal(result.groups.get("乙班").correct,1);
  const csv = gradesCSV(result,2);
  assert.ok(csv.includes("\"'=班\",\"A-01\""));
  assert.ok(csv.includes("\"B01\",\"逾期\",\"1\""));
});

test("same submission is idempotent; only cause updates reuse the existing score", async () => {
  const saved = await assign();
  const first = answer(saved.assignment,"A-01",{"arith/sum":1});
  const added = addSubmission(saved,first);
  assert.equal(added.action,"new");
  const duplicate = addSubmission(added.record,first);
  assert.equal(duplicate.action,"duplicate");
  assert.equal(duplicate.record.submissions.length,1);
  const updated = addSubmission(added.record,{...first,updatedAt:now+1,causes:{"arith/sum":"concept"}});
  assert.equal(updated.action,"updated");
  assert.equal(classReport(updated.record).overview.causes.concept,1);
  const different = addSubmission(updated.record,{...first,updatedAt:now+2,answers:{"arith/sum":0}});
  assert.equal(different.action,"conflict");
  assert.equal(different.record.submissions[0].answers["arith/sum"],1);
  const wrap = records => ({format:"allen-classroom-backup",version:1,records});
  assert.deepEqual(mergeTeacherBackup([added.record],wrap([updated.record])),[updated.record]);
  assert.throws(() => mergeTeacherBackup([updated.record],wrap([{...updated.record,roster:saved.roster.slice(0,1)}])),/冲突/);
});

test("student draft and submissions can migrate via old-format backup without overwriting finished results", async () => {
  const saved = await assign();
  const draft = studentRecord(saved.assignment,"A-01",now);
  const final = {...draft, answers:{"arith/fraction":"1/2"}, submittedAt:now+1, updatedAt:now+1, submittedDay:due};
  const reDraft = {...draft, updatedAt:now+500, answers:{"arith/fraction":"3"}};
  assert.deepEqual(mergeStudentRecords([final],[reDraft]),[final]);
  assert.deepEqual(mergeStudentRecords([draft],[final]),[final]);
  assert.throws(()=>mergeStudentRecords([final],[{...final,answers:{"arith/fraction":"1/3"}}]),/冲突/);
  const raw = JSON.stringify({format:"allen-study-backup",version:1,date:due,records:[[studentKey,readStudent([final])]]});
  const restored = parseBackup(raw,base);
  const disk = new Map([[studentKey,JSON.stringify([draft])]]);
  const storage = {getItem:key=>disk.get(key)??null,setItem:(key,value)=>disk.set(key,value),removeItem:key=>disk.delete(key)};
  assert.equal(await restoreBackup(restored,base,storage),1);
  assert.deepEqual(JSON.parse(disk.get(studentKey)),[final]);
});

test("course level mocks rotate topics; recommendations reflect due and hinted answers", () => {
  const notes = [{source:{topic:"arith",question:"sum"},reason:"calculation",next:due,updatedAt:now}];
  const saved = new Map([["arith",{fraction:{answer:"1/2",checkedAt:now,hint:true}}]]);
  const rows = makeDiagnosis(base,saved,notes,[],due);
  const filtered = examTopics(base,"math","Math");
  assert.deepEqual(buildExam(rows.filter(row=>filtered.includes(row.topic)),3,()=>.9),
    ["arith/sum","geom/area","arith/fraction"]);
  const report = topicDiagnosis(rows,base);
  assert.equal(report[0].due,1);
  assert.equal(report[0].assisted,1);
  assert.equal(report[0].wrong,0);
  assert.equal(report[0].reasons.calculation,1);
  assert.equal(report[0].seen,1);
  const path = studyPath(rows,base,route=>"/practice/#"+route,"https://example.com/mock/","Math");
  assert.equal(path[0].steps[0].href,"/practice/#review/arith/sum");
  assert.equal(new URL(path[0].mock).searchParams.get("mode"),"exam");
  assert.equal(new URL(path[0].mock).searchParams.get("course"),"Math");
  const days = [{day:"2026-12-18",active:true},{day:"2026-12-19",active:true},{day:due,active:false}];
  assert.equal(currentStreak(days,due,"2026-12-19"),2);
  assert.equal(currentStreak(days,"2026-12-22","2026-12-21"),0);
});

test("catalog validates references, image paths and official sources", () => {
  assert.deepEqual(practiceProblems(base),[]);
  assert.ok(questionProblems({...question,solution:"Unclosed $x"}).some(error=>error.includes("定界符")));
  assert.ok(questionProblems({...question,image:{src:"/images/questions/../../graph.png",alt:"x",width:40,height:40}}).length);
  assert.deepEqual(questionProblems({...question,image:{src:"/images/questions/algebra/q2.webp",alt:"Chart",width:410,height:100}}),[]);
  const patch = structuredClone(base);
  patch[0].questions[0].variant = "no/such";
  assert.match(practiceProblems(patch).join("\n"),/变式/);
  const paper = {title:"Calculus", year:2025,series:"5月",component:"FRQ",system:"ap",subject:"math",provider:"College Board",
    paper:"https://apcentral.collegeboard.org/q.pdf",mark_scheme:"https://apcentral.collegeboard.org/a.pdf",
    source:"https://apcentral.collegeboard.org/archive"};
  assert.deepEqual(paperProblems([paper]),[]);
  assert.ok(paperProblems([{...paper,source:"https://apcentral.collegeboard.org.example.com"}]).length);
});

test("inline formulas preserve escaped dollar signs and render only matched delimiters", () => {
  assert.deepEqual(questionMathSegments("Paid \\$8 for $x+1$, then $not closed"),[
    {text:"Paid $8 for ",math:false},{text:"x+1",math:true},
    {text:", then ",math:false},{text:"$not closed",math:false}
  ]);
});

test("anonymous local diagnostics reject non-page categories and discard data older than 28 days", () => {
  const recorded = rollup({
    "2026-11-20":{practice:{visits:2,errors:1}},
    "2026-12-18":{student:{visits:2}, practice:{visits:4,errors:0,stack:"private"}, "constructor":{visits:2}}},due,"study","visits");
  assert.deepEqual(recorded,{"2026-12-18":{practice:{visits:4,errors:0}},[due]:{study:{visits:1,errors:0}}});
  assert.equal(rollup(recorded,due,"study","errors")[due].study.errors,1);
});
