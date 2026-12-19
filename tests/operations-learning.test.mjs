import test from "node:test";
import assert from "node:assert/strict";
import {duplicateQuestions, prepareBatch, questionFormulas, revisionsFor} from "../assets/js/catalog-audit.mjs";
import {indexQuestions, makeDiagnosis} from "../assets/js/adaptive-study.mjs";
import {checkinKey, makeSprint, mergeCheckins, readCheckins, relatedQuestions} from "../assets/js/exam-plan.mjs";
import {parseBackup} from "../assets/js/study-backup.mjs";
import {parseQuestionFeedback} from "../assets/js/question-feedback.mjs";
import {parentNote, reportingCSV, statusText, teacherReport, teacherSummary} from "../assets/js/teacher-reports.mjs";
import {addSubmission, createAssignment, mergeTeacherBackup, parseRoster} from "../assets/js/classroom-model.mjs";

const q = {id:"root",skill:"方程求根",en:"Find $x$ in $x+2=4$.",zh:"求 $x+2=4$ 的解。",options:["1","2","4"],answer:1,
  hint:"移项",solution:"$x=2$",fix:"核对原式"};
const q2 = {...q,id:"factor",skill:"方程分解",en:"Factor $x^2+x$.",zh:"分解多项式 $x^2+x$。",variant:"algebra/root"};
const p = {...q,id:"wave",skill:"波长",en:"State the wavelength.",zh:"写出波长。"};
const topics = [{id:"algebra",title:"Algebra",subject:"math",course:"AP Precalculus",questions:[q,q2]},
  {id:"wave",title:"Waves",subject:"physics",course:"Cambridge 9702",questions:[p]}];
const index = indexQuestions(topics);
const version = "2026.12.20-r4";
const release = "2026-12-20";
const batch = (...items)=>({format:"allen-catalog-changes",version:1,baseVersion:version,items});
const item = (operation,question,extra={})=>({topic:"algebra",operation,note:"核对解析",question,...extra});

test("batch editing preserves published grading and produces an auditable content/solution log",async()=>{
  const result = prepareBatch(topics,batch(item("edit",{...q,solution:"两边减 $2$ 得 $x=2$。"},{feedback:"AB-123"})),version,release);
  assert.equal(result.topics[0].questions[0].answer,1);
  assert.equal(result.log.changes[0].promptChanged,false);
  assert.equal(result.log.changes[0].explanationChanged,true);
  assert.equal(result.log.changes[0].feedback,"AB-123");
  const {revisions} = (await revisionsFor(result.log,topics,result.topics)).changes[0];
  assert.equal(revisions.promptBefore,revisions.promptAfter);
  assert.notEqual(revisions.explanationBefore,revisions.explanationAfter);
  assert.match(revisions.explanationAfter,/^[a-f0-9]{64}$/);
  assert.ok(questionFormulas(result.changed[0]).includes("x+2=4"));
  assert.throws(()=>prepareBatch(topics,batch(item("edit",{...q,answer:0})),version,release),/新 ID/);
  assert.throws(()=>prepareBatch(topics,batch(item("edit",{...q,solution:"已经减少"})), "old",release),/版本/);
});

test("same normalized prompt conflicts with different answers, while math operators remain distinct",()=>{
  const edited = {...q,id:"new",en:"Find  $x$ in $x+2=4$",answer:0};
  assert.throws(()=>prepareBatch(topics,batch(item("add",edited)),version,release),/答案冲突/);
  const next = {...q,id:"different",en:"Find $x$ in $x-2=4$.",zh:"求 $x-2=4$ 的解。"};
  const accepted = prepareBatch(topics,batch(item("add",next)),version,release);
  assert.equal(accepted.log.changes[0].feedback,undefined);
  assert.deepEqual(duplicateQuestions(accepted.topics),[]);
});

test("sprint favors due reviews, limits late revision and reduces tasks for today's work",()=>{
  const reviews = [{source:{topic:"algebra",question:"root"},next:release,reason:"calculation",updatedAt:1}];
  const diagnosis = makeDiagnosis(topics,new Map(),reviews,[],release);
  const course = "AP Precalculus";
  const midway = makeSprint(diagnosis,{exam:"2026-12-26",today:release,course});
  assert.equal(midway.phase,"sprint");
  assert.deepEqual(midway.tasks.map(task=>task.ref),["algebra/root","algebra/factor"]);
  assert.match(midway.tasks[0].why,/计算失误/);
  assert.equal(makeSprint(diagnosis,{exam:release,today:release,loggedToday:1}).tasks.length,0);
  assert.deepEqual(makeSprint(diagnosis,{exam:"2026-12-21",today:release}).tasks.map(row=>row.ref),["algebra/root"]);
  assert.equal(relatedQuestions(new Map(topics.map(topic=>[topic.id,topic])),"algebra/factor",q2)[0].kind,"variant");
});

test("check-in dates validate and merge without changing the historic backup schema",()=>{
  assert.deepEqual(mergeCheckins(["2026-12-19"],[release,"2026-12-19"]),["2026-12-19",release]);
  assert.throws(()=>readCheckins(["2026-02-30"]),/格式/);
  const snapshot = {format:"allen-study-backup",version:1,date:release,records:[[checkinKey,[release]]]};
  assert.deepEqual(parseBackup(JSON.stringify(snapshot),topics)[checkinKey],[release]);
});

test("feedback keeps a valid question and revision and strips unrelated fields",()=>{
  const ticket = {id:"issue-001",format:"allen-question-feedback",version:1,ref:"algebra/root",release:version,type:"answer",
    note:"请核对选项",extra:"ignored"};
  assert.equal(parseQuestionFeedback(ticket,index).extra,undefined);
  assert.throws(()=>parseQuestionFeedback({...ticket,ref:"elsewhere/question"},index),/题号/);
});

test("teacher filters and parent report select one stable class and anonymous ID",async()=>{
  const record = await createAssignment({id:"abcdefab-1234-4321-aaaa-aabbccddeeff",title:"AP Practice",due:release,refs:["algebra/root"],
    roster:parseRoster("甲班 | A01 A02\n乙班 | B01")},index);
  const time=Date.parse(release+"T06:45:00Z");
  const initial = {format:"allen-class-submission",version:1,assignmentId:record.assignment.id,code:"A01",submittedAt:time,
    updatedAt:time,submittedDay:release,answers:{"algebra/root":0},causes:{}};
  const submitted = addSubmission(record,initial).record;
  const reviewed = {...submitted,classified:{A01:true}};
  const other = {...reviewed,roster:[{code:"A01",group:"乙班"}],assignment:{...reviewed.assignment,title:"Other Class"}};
  const selected=teacherReport([reviewed,other],index,{group:"甲班",subject:"math",system:"ap",from:release,to:release});
  assert.deepEqual(teacherSummary(selected),{assigned:2,submitted:1,checked:1,correct:0,total:1});
  assert.match(statusText(selected[0]),/教师已复核/);
  assert.match(reportingCSV(selected),/A02/);
  const note=parentNote(teacherReport([reviewed,other],index,{}),"A01","甲班");
  assert.match(note,/AP Practice/);
  assert.doesNotMatch(note,/A02|B01|Other Class/);
  assert.throws(()=>parentNote(selected,"A01",""),/班级/);
  assert.equal(teacherReport([reviewed],index,{subject:"physics",system:"ap"}).length,0);
  const updated=addSubmission(reviewed,{...initial,updatedAt:time+1,causes:{"algebra/root":"reading"}}).record;
  assert.deepEqual(updated.classified,{});
  const backup={format:"allen-classroom-backup",version:1,records:[reviewed]};
  assert.deepEqual(mergeTeacherBackup([submitted],backup)[0].classified,{A01:true});
});
