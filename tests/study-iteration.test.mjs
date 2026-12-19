import test from "node:test";
import assert from "node:assert/strict";
import {makeDiagnosis, indexQuestions, selectAdaptive} from "../assets/js/adaptive-study.mjs";
import {changeMock, createMock, readMockBook, scoreMock, submitMock} from "../assets/js/mock-state.mjs";
import {planKey, topicProgressPrefix} from "../assets/js/learning-progress.mjs";
import {exportBackup, parseBackup, reminderCalendar, restoreBackup} from "../assets/js/study-backup.mjs";
import {reviewStorageKey} from "../assets/js/study-state.mjs";

const topics = [
  {id:"algebra", subject:"math", questions:[
    {id:"root", answer:2, options:["1","0","2"]},
    {id:"fraction", answer:.5}
  ]},
  {id:"geometry", subject:"math", questions:[{id:"angle", answer:30}]},
  {id:"waves", subject:"physics", questions:[{id:"speed", answer:4}]}
];
const index = indexQuestions(topics);
const today = "2026-12-20";
const start = Date.UTC(2026,11,20);
const entry = (answer, checkedAt = start, hint = false) => ({answer, checkedAt, hint});
const review = (next, updatedAt) => ({id:"practice-algebra--root", title:"First root", subject:"math", reason:"calculation",
  note:"Use both roots.", next, streak:next ? 0 : 4, updatedAt, source:{topic:"algebra",question:"root"}});

function disk(initial = {}) {
  const data = new Map(Object.entries(initial).map(([key,value]) => [key,JSON.stringify(value)]));
  return {
    get length() {return data.size;},
    key(i) {return [...data.keys()][i] ?? null;},
    getItem(key) {return data.get(key) ?? null;},
    setItem(key,value) {data.set(key,value);},
    removeItem(key) {data.delete(key);}
  };
}

test("due questions precede incorrect and unknown ones; recent mastery can supersede a stale answer",()=>{
  const responses = new Map([["algebra",{root:entry(1),fraction:entry("1/2",start,true)}]]);
  const rows = makeDiagnosis(topics,responses,[review(today,start)],[],today);
  assert.deepEqual(selectAdaptive(rows,3,"math"),["algebra/root","algebra/fraction","geometry/angle"]);
  assert.equal(rows.find(row=>row.ref==="waves/speed").status,"unseen");
  const passed = makeDiagnosis(topics,responses,[review(null,start+1)],[],today);
  assert.equal(passed.find(row=>row.ref==="algebra/root").status,"correct");
});

test("adaptive assembly rotates topics within one priority and honors the chosen subject",()=>{
  const rows=makeDiagnosis(topics,new Map(),[],[],today);
  assert.deepEqual(selectAdaptive(rows,3,"math"),["algebra/root","geometry/angle","algebra/fraction"]);
});

test("mock scoring accepts numeric fractions, leaves unsupported expressions unanswered, and freezes at expiration",()=>{
  const refs=["algebra/root","algebra/fraction","geometry/angle"];
  const id="local-mock-0001";
  let book=createMock(readMockBook(null,topics),{id,refs,minutes:8},start);
  book=changeMock(book,id,p=>({...p,answers:{"algebra/root":2,"algebra/fraction":"1/2","geometry/angle":"30deg"}}), start+100);
  const deadline=start+8*60000;
  book=changeMock(book,id,p=>({...p,answers:{}}),deadline+5000);
  const result=scoreMock(book.papers[0],index);
  assert.equal(book.active,null);
  assert.equal(book.papers[0].finishedAt,deadline);
  assert.equal(result.score,2);assert.equal(result.answered,2);
  assert.deepEqual(result.items.map(q=>q.result),["correct","correct","unanswered"]);
  assert.equal(submitMock(book,id,deadline+6000),book);
});

test("backup merges per-question timestamps and preserves unrelated site records",async()=>{
  const key=topicProgressPrefix+"algebra";
  const old={root:entry(1,start+50),fraction:entry("1/2",start+100)};
  const current={root:entry(2,start+200)};
  const source=disk({[key]:old,[reviewStorageKey]:[review(today,start)],"theme":"dark"});
  const live=disk({[key]:current,[reviewStorageKey]:[review(null,start+5)],"theme":"light"});
  const output=exportBackup(topics,source);
  assert.deepEqual(output.skipped,[]);
  assert.equal(output.backup.records.some(([key])=>key==="theme"),false);
  await restoreBackup(parseBackup(JSON.stringify(output.backup),topics),topics,live);
  assert.deepEqual(JSON.parse(live.getItem(key)),{...current,fraction:old.fraction});
  assert.equal(JSON.parse(live.getItem(reviewStorageKey))[0].next,null);
  assert.equal(JSON.parse(live.getItem("theme")),"light");
});

test("invalid backup input cannot overwrite unrelated keys, and a failed write rolls back earlier writes",async()=>{
  const key=topicProgressPrefix+"algebra";
  const plan={exam:"",examName:"",items:[]};
  const malicious={format:"allen-study-backup",version:1,date:today,records:[["theme","dark"]]};
  assert.throws(()=>parseBackup(JSON.stringify(malicious),topics),TypeError);
  const live=disk({[planKey]:plan});
  const set=live.setItem;
  live.setItem=(k,v)=>{if(k===key) throw new Error("quota"); set(k,v);};
  await assert.rejects(restoreBackup({[planKey]:{...plan,exam:today},[key]:{root:entry(2)}},topics,live),/quota/);
  assert.deepEqual(JSON.parse(live.getItem(planKey)),plan);
  assert.equal(live.getItem(key),null);
});

test("reminder calendar represents local all-day review and exam dates without putting titles into UID",()=>{
  const plan={exam:"2026-12-25",examName:"exam, A; B\nline",items:[]};
  const result=reminderCalendar([review("2026-12-22",start)],plan,new Date(2026,11,20,13));
  assert.equal(result.count,2);
  assert.match(result.text,/DTSTART;VALUE=DATE:20261222\r\nDTEND;VALUE=DATE:20261223/);
  assert.match(result.text,/SUMMARY:exam\\, A\\; B\\nline/);
  assert.match(result.text,/UID:exam-2026-12-25@allenedu.github.io/);
});
