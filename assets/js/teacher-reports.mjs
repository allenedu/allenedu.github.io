import {classReport} from "./classroom-model.mjs";
import {csvCell} from "./learning-progress.mjs?v=2";
import {reasons} from "./study-state.mjs?v=2";

export function courseSystem(course) {
  if (/^AP\b/i.test(course)) return "ap";
  if (/^IB\b/i.test(course)) return "ib";
  if (/^(Edexcel|Cambridge)\b/i.test(course)) return "alevel";
  return "other";
}

export function teacherReport(records, index, filters) {
  const results = [];
  for (const record of records) {
    const {assignment, roster, classified = {}} = record;
    if (filters.from && assignment.due < filters.from || filters.to && assignment.due > filters.to) continue;
    const topics = assignment.items.map(item=>index.get(item.ref)?.topic).filter(Boolean);
    const matches = topics.some(topic=>(!filters.subject || topic.subject === filters.subject) &&
      (!filters.system || courseSystem(topic.course) === filters.system));
    if ((filters.subject || filters.system) && !matches) continue;
    const students = roster.filter(row=>(!filters.group || row.group === filters.group) &&
      (!filters.code || row.code === filters.code));
    if (!students.length) continue;
    const subset = new Set(students.map(row=>row.code));
    const report = classReport({...record,roster:students,submissions:record.submissions.filter(row=>subset.has(row.code))});
    for (const student of report.students) {
      results.push({title:assignment.title, id:assignment.id, due:assignment.due, max:assignment.items.length,
        ...student, checked:!!student.submission && classified[student.code] === true,
        misses:student.items.flatMap((item,i)=>item.result === "incorrect" || item.result === "unanswered"
          ? [{label:record.keys[i].label,result:item.result,cause:item.cause}] : [])});
    }
  }
  return results.sort((a,b) => b.due.localeCompare(a.due) || a.title.localeCompare(b.title,"zh"));
}

export function teacherSummary(rows) {
  const received = rows.filter(row=>row.submission);
  return {assigned:rows.length, submitted:received.length, checked:received.filter(row=>row.checked).length,
    correct:received.reduce((sum,row)=>sum+row.correct,0), total:received.reduce((sum,row)=>sum+row.max,0)};
}

export function statusText(row) {
  if (!row.submission) return "未收到";
  return (row.checked ? "教师已复核" : "自动评分，待复核") + (row.late ? " · 逾期" : "");
}

export function reportingCSV(rows) {
  const head = ["作业","截止","班级","匿名编号","批改状态","得分","满分"];
  return "\uFEFF"+[head,...rows.map(row=>[row.title,row.due,row.group,row.code,statusText(row),
    row.submission ? row.correct : "",row.max])].map(row=>row.map(csvCell).join(",")).join("\r\n");
}

export function parentNote(rows, code, group) {
  if (!code || !group) throw new Error("请同时选择班级并填写学生编号。");
  const selected = rows.filter(row=>row.code===code && row.group===group);
  if (!selected.length) throw new Error("这个编号在所选范围内暂无作业。");
  const summary = teacherSummary(selected);
  const next = new Map();
  for (const row of selected.filter(row=>row.submission)) {
    for (const item of row.misses) {
      if (!next.has(item.label)) next.set(item.label,0);
      next.set(item.label,next.get(item.label)+1);
    }
  }
  const suggest = [...next].sort((a,b)=>b[1]-a[1]).slice(0,3).map(([name])=>name);
  return ["Allen 智学 · 学习报告","学生编号 "+code,
    "已收到 "+summary.submitted+"/"+summary.assigned+" 份答卷 · 教师已复核 "+summary.checked+" 份",
    ...selected.map(row=>row.due+" · "+row.title+" · "+statusText(row)+(row.submission
      ? " · "+row.correct+"/"+row.max+(row.misses.length ? " · "+row.misses.map(item=>item.label+
        (item.result==="unanswered" ? "（未答）" : reasons[item.cause] ? "（"+reasons[item.cause]+"）" : "")).join("、") : "") : "")),
    "下一步 "+(suggest.length ? "优先复习 "+suggest.join("、") : "继续记录作答，以便判断需要巩固的考点。")].join("\n");
}
