import {parentNote, reportingCSV, statusText, teacherReport, teacherSummary} from "./teacher-reports.mjs";
import {mountQuestionImage} from "./catalog-content.mjs";
import {indexQuestions} from "./adaptive-study.mjs";
import {answerStatus} from "./practice-state.mjs?v=4";
import {appendMath} from "./question-math.mjs?v=3";
import {mountPracticePlot} from "./practice-plot.mjs?v=1";
import {changeStored, readLocal} from "./learning-progress.mjs?v=2";
import {dateKey, reasons} from "./study-state.mjs?v=2";
import {copyTaskText} from "./task-state.mjs?v=1";
import {loadPracticeCatalog} from "./practice-catalog.mjs";
import {addSubmission, classBackupLimit, classFileLimit, classReport, createAssignment, gradesCSV, maxAssignments,
  maxQuestions, mergeTeacherBackup, openAssignment, parseRoster, readStudent, readTeacher, storeStudent,
  studentKey, studentRecord, submissionFile, teacherKey} from "./classroom-model.mjs?v=4";

const root = document.querySelector("[data-classroom]");
if (root) void start(root);

function el(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function button(label, action, style = "study-minor") {
  const control = el("button", label, style);
  control.type = "button";
  control.addEventListener("click", action);
  return control;
}

function download(name, content, type = "application/json") {
  const href = URL.createObjectURL(new Blob([content], {type}));
  const link = el("a");
  link.href = href;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

function downloadJSON(prefix, data, formatted = true) {
  download(prefix + ".json", JSON.stringify(data, null, formatted ? 2 : 0));
}

async function readFile(file, limit = classFileLimit) {
  if (!file || file.size > limit) throw new Error("请选择 " + (limit / 1000000) + " MB 以下的 Allen 智学 JSON 文件。");
  try {return JSON.parse(await file.text());}
  catch {throw new Error("无法读取 JSON 文件。");}
}

const percentage = (part, all) => all ? (part / all * 100).toFixed(1).replace(/\.0$/, "") + "%" : "—";
const labelCause = cause => reasons[cause] ?? "未标注";

function table(label, columns, rows) {
  const frame = el("div", undefined, "classroom-table-wrap");
  frame.tabIndex = 0;
  frame.setAttribute("role", "region");
  frame.setAttribute("aria-label", label);
  const grid = el("table", undefined, "classroom-table");
  const caption = el("caption", label);
  const headings = el("tr");
  for (const col of columns) {
    const cell = el("th", col);
    cell.scope = "col";
    headings.append(cell);
  }
  const head = el("thead");
  head.append(headings);
  const body = el("tbody");
  for (const row of rows) {
    const line = el("tr");
    row.forEach((value, i) => {
      const cell = el(i ? "td" : "th", String(value));
      if (!i) cell.scope = "row";
      line.append(cell);
    });
    body.append(line);
  }
  grid.append(caption, head, body);
  frame.append(grid);
  return frame;
}

async function start(page) {
  const $ = selector => page.querySelector(selector);
  const status = $("[data-class-status]");
  const studentForm = $("[data-student-form]");
  const teacherForm = $("[data-teacher-form]");
  const work = $("[data-student-work]");
  const history = $("[data-student-history]");
  const reportArea = $("[data-class-reports]");
  const selected = new Set();
  const openReports = new Set();
  let topics, index, student, teacher = [], learners = [], readOnlyTeacher, readOnlyStudent;
  let plots = [];
  let opened = 0;

  function show(text, local = status) {
    local.textContent = text;
  }

  function reportError(error, local) {
    const message = error?.name === "QuotaExceededError" || error?.name === "SecurityError"
      ? "浏览器无法保存。请检查站点存储或先备份已有数据。" : error?.message || "这次操作没有完成，请重试。";
    show(message, local);
  }

  async function handle(control, action, local) {
    control.disabled = true;
    try {await action();}
    catch (error) {reportError(error, local);}
    finally {control.disabled = false;}
  }

  try {
    topics = await loadPracticeCatalog(page.dataset.catalog);
    index = indexQuestions(topics);
  } catch {
    show("题库没有加载成功。请刷新页面后再试。");
    return;
  }

  function loadRecords() {
    try {teacher = readTeacher(readLocal(teacherKey, [])); readOnlyTeacher = false;}
    catch {readOnlyTeacher = true; show("一类教师记录无法读取，原数据已保留。");}
    try {learners = readStudent(readLocal(studentKey, [])); readOnlyStudent = false;}
    catch {readOnlyStudent = true; show("一类学生记录无法读取，原数据已保留。");}
  }

  async function changeTeacher(change) {
    if (readOnlyTeacher) throw new Error("本机教师记录无法读取，已保留原数据。");
    teacher = await changeStored(teacherKey, [], old => readTeacher(change(readTeacher(old))));
  }

  async function changeStudent(change) {
    if (readOnlyStudent) throw new Error("本机学生记录无法读取，已保留原数据。");
    learners = await changeStored(studentKey, [], old => readStudent(change(readStudent(old))));
  }

  function updateCount() {
    $("[data-class-choice-count]").textContent = "已选 " + selected.size + " / " + maxQuestions + " 题";
    for (const input of page.querySelectorAll("[data-class-questions] input")) {
      input.disabled = !input.checked && selected.size >= maxQuestions;
    }
  }

  for (const topic of topics) {
    const details = el("details");
    details.append(el("summary", topic.title + " · " + topic.course));
    for (const question of topic.questions) {
      const ref = topic.id + "/" + question.id;
      const label = el("label", undefined, "classroom-check");
      const input = el("input");
      input.type = "checkbox";
      input.addEventListener("change", () => {
        if (input.checked) selected.add(ref);
        else selected.delete(ref);
        updateCount();
      });
      label.append(input, el("span", question.skill));
      details.append(label);
    }
    $("[data-class-questions]").append(details);
  }
  updateCount();

  teacherForm.addEventListener("submit", event => {
    event.preventDefault();
    void handle(event.submitter, async () => {
      const data = new FormData(teacherForm);
      if (!selected.size) throw new Error("请先勾选至少一道题。");
      const record = await createAssignment({id: crypto.randomUUID(), title: data.get("title").trim(),
        due: data.get("due"), refs: [...selected], roster: parseRoster(data.get("roster"))}, index);
      await changeTeacher(old => {
        if (old.length >= maxAssignments) throw new Error("最多保留 15 份作业。请先备份并移除已归档作业。");
        return [record, ...old];
      });
      downloadJSON("Allen-作业-" + record.assignment.id, record.assignment);
      teacherForm.reset();
      selected.clear();
      updateCount();
      openReports.add(record.assignment.id);
      renderReports();
      show("作业已保存并下载。请把作业 JSON 和各自的匿名编号分发给学生。");
    });
  });

  $("[data-class-backup]").addEventListener("click", () => {
    if (readOnlyTeacher) {show("本机教师记录无法读取。"); return;}
    downloadJSON("Allen-教师备份-" + dateKey(), {format: "allen-classroom-backup", version: 1, records: teacher}, false);
    show("教师备份已下载。请私下保管，文件包含各班编号与作答。");
  });

  $("[data-class-restore]").addEventListener("change", async event => {
    const input = event.currentTarget;
    const file = input.files[0];
    input.value = "";
    if (!file) return;
    await handle(input, async () => {
      const raw = await readFile(file, classBackupLimit);
      await changeTeacher(old => mergeTeacherBackup(old, raw));
      renderReports();
      show("教师备份已合并，本机原有作业保留。");
    });
  });

  function renderReports() {
    refreshCrossReport();
    reportArea.replaceChildren();
    if (readOnlyTeacher) {reportArea.append(el("p", "本机教师记录无法读取。", "study-empty")); return;}
    if (!teacher.length) {reportArea.append(el("p", "发布作业后，在这里导入答卷并查看班级数据。", "study-empty")); return;}
    for (const record of teacher) {
      const {assignment} = record;
      const report = classReport(record);
      const {overview, groups} = report;
      const details = el("details", undefined, "classroom-report");
      details.open = openReports.has(assignment.id);
      details.addEventListener("toggle", () => {
        if (details.open) openReports.add(assignment.id);
        else openReports.delete(assignment.id);
      });
      details.append(el("summary", assignment.title + " · 已导入 " + overview.submitted + "/" + overview.assigned + " 份"));
      const form = el("label", "导入学生答卷（可多选）", "study-field");
      const input = el("input");
      input.type = "file";
      input.accept = ".json,application/json";
      input.multiple = true;
      form.append(input);
      input.addEventListener("change", async () => {
        const files = [...input.files];
        input.value = "";
        if (!files.length) return;
        await handle(input, async () => {
          if (files.length > 80 || files.reduce((sum, file) => sum + file.size, 0) > classFileLimit) {
            throw new Error("每批最多 80 份文件，总大小不超过 2 MB，请分批导入。");
          }
          const parsed = await Promise.allSettled(files.map(file => readFile(file)));
          let counts;
          await changeTeacher(old => old.map(item => {
            if (item.assignment.id !== assignment.id) return item;
            counts = {new:0, updated:0, duplicate:0, conflict:0, rejected:0};
            for (const result of parsed) {
              try {
                if (result.status !== "fulfilled") throw result.reason;
                const next = addSubmission(item, result.value);
                counts[next.action]++;
                item = next.record;
              } catch {counts.rejected++;}
            }
            return item;
          }));
          if (!counts) throw new Error("作业已从本机移除，本次没有导入。");
          renderReports();
          show("导入 " + counts.new + " 份，更新错因 " + counts.updated + " 份，跳过重复 " + counts.duplicate +
            " 份，保留原件并跳过冲突 " + counts.conflict + " 份，拒绝格式或编号不匹配 " + counts.rejected + " 份。");
        });
      });
      const actions = el("div", undefined, "study-actions");
      const feedback = el("textarea");
      feedback.readOnly = true;
      feedback.rows = 5;
      feedback.hidden = true;
      feedback.setAttribute("aria-label", "班级课程反馈文本");
      const mostMissed = [...report.questions].filter(question => question.wrong > 0)
        .sort((a,b) => b.wrong - a.wrong).slice(0,3);
      const note = Object.entries(overview.causes).filter(([,count]) => count).sort((a,b) => b[1] - a[1]);
      feedback.value = ["课程反馈 · " + assignment.title, "截止 " + assignment.due,
        "完成率 " + percentage(overview.submitted, overview.assigned) + "（" + overview.submitted + "/" + overview.assigned + "）",
        "正确率 " + percentage(overview.correct, overview.possible) + "（未答计 0 分）",
        "建议复讲 " + (mostMissed.map(row => row.label + "（" + row.wrong + " 份答错）").join("、") || "暂无足够错题数据"),
        "学生自评错因 " + (note.map(([cause,count]) => labelCause(cause) + " " + count).join("、") || "暂无")].join("\n");
      actions.append(button("下载作业", () => downloadJSON("Allen-作业-" + assignment.id, assignment)),
        button("导出成绩 CSV", () => download("Allen-成绩-" + assignment.id + ".csv",
          gradesCSV(report, assignment.items.length), "text/csv;charset=utf-8")),
        button("复制课程反馈", async () => {
          if (await copyTaskText(feedback.value)) {show("已复制班级反馈。"); return;}
          feedback.hidden = false;
          feedback.focus();
          feedback.select();
        }), form);
      const scoreText = "截止 " + assignment.due + " · 完成率 " + percentage(overview.submitted, overview.assigned) +
        " · 正确率 " + percentage(overview.correct, overview.possible) + " · 按时 " + overview.onTime +
        " 份 · 空题 " + overview.blank + " 道";
      details.append(el("p", scoreText), actions, feedback,
        el("p", "完成率按教师已导入答卷 ÷ 名单人数。正确率按已导入答卷的总题数计算，空题计 0 分。提交日期采用学生设备的当地日期。", "hub-muted"),
        table("各班对比", ["班级","完成","完成率","正确率","按时"], [...groups].map(([group, data]) =>
          [group, data.submitted + "/" + data.assigned, percentage(data.submitted,data.assigned),
            percentage(data.correct,data.possible), data.onTime])),
        table("题目正确率", ["考点","答对","答错","未答","正确率"], report.questions.map(question =>
          [question.label, question.correct, question.wrong, question.blank, percentage(question.correct, overview.submitted)])),
        el("p", "学生自评错因 " + (note.map(([cause,count]) => labelCause(cause) + " " + count).join(" · ") || "暂无") +
          "。未答另计；未自评的错题归为未标注。", "hub-muted"));
      const roster = el("details");
      roster.append(el("summary", "逐人查看"), table("作业成绩", ["匿名编号","班级","状态","得分"], report.students.map(row =>
        [row.code, row.group, row.submission ? row.late ? "逾期" : "按时" : "未导入", row.submission ? row.correct : "—"])));
      const reviewForm = el("fieldset");
      reviewForm.append(el("legend","教师复核"));
      for (const row of report.students.filter(row=>row.submission)) {
        const label = el("label",undefined,"classroom-check");
        const checkbox = el("input");
        checkbox.type = "checkbox";
        checkbox.checked = record.classified?.[row.code] === true;
        label.append(checkbox,el("span",row.code+" · "+(checkbox.checked ? "已复核" : "待复核")));
        checkbox.addEventListener("change",async ()=>{
          const checked = checkbox.checked;
          await handle(checkbox,async ()=>{
            await changeTeacher(old=>old.map(item=>{
              if (item.assignment.id!==assignment.id) return item;
              if (!item.submissions.some(submission=>submission.code===row.code && submission.updatedAt===row.submission.updatedAt)) {
                throw new Error("该答卷已更新，请重新核对。");
              }
              const classified={...item.classified};
              if (checked) classified[row.code]=true;
              else delete classified[row.code];
              return {...item,classified};
            }));
            label.querySelector("span").textContent = row.code+" · "+(checked ? "已复核" : "待复核");
            refreshCrossReport();
            show(checked ? "已保存复核状态。" : "已改为待复核。");
          });
          const current = teacher.find(item=>item.assignment.id===assignment.id);
          checkbox.checked = current?.classified?.[row.code] === true;
        });
        reviewForm.append(label);
      }
      if (reviewForm.children.length > 1) details.append(reviewForm);
      const remove = button("从本机移除这份作业", event => {
        if (!confirm("移除这份作业及本机成绩？如需保留，请先下载教师备份。")) return;
        void handle(event.currentTarget, async () => {
          await changeTeacher(old => old.filter(item => item.assignment.id !== assignment.id));
          openReports.delete(assignment.id);
          renderReports();
          show("已移除本机作业及这份作业的导入成绩。");
        });
      });
      details.append(roster, remove);
      reportArea.append(details);
    }
  }

  const filters = $("[data-teacher-filters]");
  const parent = $("[data-parent-text]");
  const parentDownload = $("[data-parent-download]");
  const crossStatus = $("[data-cross-status]");
  const downloadFiltered = $("[data-cross-csv]");
  let filtered = [];
  function refreshCrossReport() {
    parent.hidden = true;
    parent.value = "";
    parentDownload.disabled = true;
    const oldGroup = filters.elements.group.value;
    const names = [...new Set(teacher.flatMap(row=>row.roster.map(student=>student.group)))].sort();
    filters.elements.group.replaceChildren(new Option("全部班级",""),...names.map(name=>new Option(name,name)));
    if (names.includes(oldGroup)) filters.elements.group.value = oldGroup;
    const input = Object.fromEntries(new FormData(filters));
    input.code = input.code.trim().toUpperCase();
    const badRange = input.from && input.to && input.from > input.to;
    filtered = badRange || readOnlyTeacher ? [] : teacherReport(teacher,index,input);
    const total = teacherSummary(filtered);
    const area = $("[data-cross-results]");
    area.replaceChildren();
    downloadFiltered.disabled = !filtered.length;
    if (badRange) {crossStatus.textContent = "开始日期应早于或等于结束日期。"; return;}
    if (!filtered.length) {crossStatus.textContent = "此范围暂无作业记录。"; return;}
    crossStatus.textContent = "应交 " + total.assigned + " 份 · 已收 " + total.submitted + " 份 · 已复核 " +
      total.checked + " 份 · 完成率 " + percentage(total.submitted,total.assigned) +
      " · 正确率 " + percentage(total.correct,total.total);
    area.append(table("筛选后的作业",["作业","截止日期","班级","编号","批改状态","得分"],
      filtered.map(row=>[row.title,row.due,row.group,row.code,statusText(row),row.submission ? row.correct+"/"+row.max : "—"])));
  }
  filters.addEventListener("input",refreshCrossReport);
  filters.addEventListener("submit",event=>event.preventDefault());
  filters.addEventListener("reset",()=>queueMicrotask(refreshCrossReport));
  $("[data-week-filter]").addEventListener("click",()=>{
    filters.elements.from.value = dateKey(new Date(),-6);
    filters.elements.to.value = dateKey();
    refreshCrossReport();
  });
  downloadFiltered.addEventListener("click",()=>download("Allen-筛选成绩-"+dateKey()+".csv",reportingCSV(filtered),"text/csv;charset=utf-8"));
  $("[data-parent-preview]").addEventListener("click",()=>{
    try {
      parent.value = parentNote(filtered,filters.elements.code.value.trim().toUpperCase(),filters.elements.group.value);
      parent.hidden = false;
      parentDownload.disabled = false;
      parent.focus();
    } catch (error) {crossStatus.textContent = error.message;}
  });
  parentDownload.addEventListener("click",()=>{
    if (parent.value && !parent.hidden) download("Allen-家长报告-"+dateKey()+".txt",parent.value,"text/plain;charset=utf-8");
  });

  function renderStudentHistory() {
    history.replaceChildren();
    if (!learners.length) return;
    const list = el("ul", undefined, "hub-list");
    for (const row of learners) {
      const item = el("li", undefined, "hub-row");
      item.append(el("span", row.assignment.title + " · " + row.code + " · " + (row.submittedAt ? "已提交" : "草稿")),
        button(row.submittedAt ? "查看结果" : "继续作答", event => {
          void handle(event.currentTarget, () => openStudent(row.assignment, row.code, true));
        }));
      if (row.submittedAt) item.append(button("下载答卷", () =>
        downloadJSON("Allen-答卷-" + row.assignment.id + "-" + row.code, submissionFile(row))));
      item.append(button("移除记录", event => {
        if (!confirm("要移除这份本机作答记录吗？")) return;
        void handle(event.currentTarget, async () => {
          await changeStudent(old => old.filter(item => item.assignment.id !== row.assignment.id || item.code !== row.code));
          if (student?.assignment.id === row.assignment.id && student.code === row.code) {
            student = undefined;
            redrawStudent();
          }
          renderStudentHistory();
          show("已移除本机作答记录。");
        });
      }));
      list.append(item);
    }
    const details = el("details");
    details.open = true;
    details.append(el("summary", "本机作业记录"), list);
    history.append(details);
  }

  async function openStudent(raw, code, focus = false) {
    const request = ++opened;
    const assignment = await openAssignment(raw, index);
    if (request !== opened) return;
    const created = studentRecord(assignment, code);
    await changeStudent(old => {
      const exists = old.find(row => row.assignment.id === assignment.id && row.code === created.code);
      if (exists && JSON.stringify(exists.assignment) !== JSON.stringify(created.assignment)) throw new Error("这份作业与本机的作业版本冲突。");
      return exists ? old : storeStudent(old, created);
    });
    if (request !== opened) return;
    student = learners.find(row => row.assignment.id === assignment.id && row.code === created.code);
    redrawStudent(focus);
    renderStudentHistory();
    show("已打开作业。");
  }

  studentForm.addEventListener("submit", event => {
    event.preventDefault();
    void handle(event.submitter, async () => {
      const raw = await readFile(studentForm.elements.assignment.files[0]);
      await openStudent(raw, studentForm.elements.code.value, true);
      studentForm.reset();
    });
  });

  function saveStudent(current, edit) {
    return changeStudent(old => {
      const latest = old.find(row => row.assignment.id === current.assignment.id && row.code === current.code);
      if (!latest) throw new Error("本机记录已移除，请重新打开作业。");
      return storeStudent(old, edit(latest));
    }).then(() => {
      const next = learners.find(row => row.assignment.id === current.assignment.id && row.code === current.code);
      if (student?.assignment.id === current.assignment.id && student.code === current.code) student = next;
      return next;
    });
  }

  function redrawStudent(focus = false) {
    for (const clean of plots) clean();
    plots = [];
    work.replaceChildren();
    if (!student) return;
    const current = student;
    const heading = el("h3", current.assignment.title);
    heading.tabIndex = -1;
    work.append(heading, el("p", "截止 " + current.assignment.due + " · 匿名编号 " + current.code, "hub-muted"));
    if (current.submittedAt) drawStudentResult(current);
    else drawStudentQuestions(current);
    if (focus) heading.focus();
  }

  function drawStudentQuestions(current) {
    const form = el("form", undefined, "classroom-form");
    const editor = new Map();
    const errors = el("p", "", "classroom-status");
    errors.setAttribute("role", "status");

    function persist(ref, value) {
      return saveStudent(current, latest => {
        if (latest.submittedAt) return latest;
        const answers = {...latest.answers};
        if (value !== undefined && value !== "") answers[ref] = value;
        else delete answers[ref];
        return {...latest, answers, updatedAt: Math.max(latest.updatedAt, Date.now())};
      }).catch(error => reportError(error, errors));
    }

    current.assignment.items.forEach(({ref}, i) => {
      const {topic,question} = index.get(ref);
      const card = el("article", undefined, "practice-panel");
      const header = el("h4", "第 " + (i + 1) + " 题 · " + question.skill);
      const prompt = el("p", undefined, "practice-prompt");
      prompt.lang = "en";
      appendMath(prompt, question.en);
      const translation = el("details");
      const translated = el("p");
      appendMath(translated, question.zh);
      translation.append(el("summary", "中文题意"), translated);
      card.append(header, el("p", topic.course, "practice-course"), prompt, translation);
      mountQuestionImage(card, question.image, page.dataset.siteRoot);
      if (question.graph) {
        const plot = el("div");
        card.append(plot);
        plots.push(mountPracticePlot(plot, question.graph, appendMath));
      }
      const field = el("fieldset", undefined, "practice-options");
      if (question.options) {
        field.append(el("legend", "请选择第 " + (i + 1) + " 题的答案"));
        const options = question.options.map((option, j) => {
          const input = el("input");
          input.type = "radio";
          input.name = "Q" + i;
          input.checked = current.answers[ref] === j;
          const label = el("label", undefined, "practice-option");
          const value = el("span");
          appendMath(value, option);
          label.append(input, el("span", "ABCD"[j], "practice-option-letter"), value);
          field.append(label);
          input.addEventListener("change", () => {if (input.checked) void persist(ref, j);});
          return input;
        });
        editor.set(ref, {value: () => {
          const chosen = options.findIndex(option => option.checked);
          return chosen < 0 ? undefined : chosen;
        }, focus: () => options[0].focus()});
      } else {
        field.append(el("legend", "请填写第 " + (i + 1) + " 题的数值"));
        const label = el("label", "第 " + (i + 1) + " 题数值" + (question.unit ? "（" + question.unit + "）" : ""), "study-field practice-number");
        const input = el("input");
        input.type = "text";
        input.inputMode = "text";
        input.autocomplete = "off";
        input.maxLength = 48;
        input.value = current.answers[ref] ?? "";
        label.append(input);
        field.append(label);
        input.addEventListener("input", () => {void persist(ref, input.value.trim());});
        editor.set(ref, {value: () => input.value.trim() || undefined, focus: () => input.focus()});
      }
      card.append(field);
      form.append(card);
    });
    const submit = el("button", "提交作答", "allen-button allen-button-small");
    submit.type = "submit";
    form.append(errors, submit);
    form.addEventListener("submit", event => {
      event.preventDefault();
      void handle(submit, async () => {
        const answers = {};
        for (const [i, {ref}] of current.assignment.items.entries()) {
          const field = editor.get(ref);
          const value = field.value();
          if (value === undefined) continue;
          if (answerStatus(index.get(ref).question, value) === "invalid") {
            field.focus();
            throw new Error("第 " + (i + 1) + " 题请输入有效数值，例如小数或分数。");
          }
          answers[ref] = value;
        }
        const blank = current.assignment.items.length - Object.keys(answers).length;
        if (blank && !confirm("还有 " + blank + " 道题未答。要提交吗？")) return;
        await saveStudent(current, latest => {
          if (latest.submittedAt) return latest;
          const now = Date.now();
          return {...latest, answers, submittedAt: now, submittedDay: dateKey(new Date(now)), updatedAt: now};
        });
        renderStudentHistory();
        redrawStudent(true);
        show("作答已在本机提交。可自评错因，再下载答卷交给老师。");
      }, errors);
    });
    work.append(form);
  }

  function drawStudentResult(current) {
    const graded = current.assignment.items.map(({ref}) => {
      const {question} = index.get(ref);
      return {ref, question, result: answerStatus(question, current.answers[ref])};
    });
    const correct = graded.filter(item => item.result === "correct").length;
    const description = el("p", "得分 " + correct + " / " + graded.length + "。答卷只在本机，下载后请自行交给老师。");
    const feedback = el("p", "", "classroom-status");
    feedback.setAttribute("role", "status");
    const downloadControl = button("下载答卷 JSON", () => {
      try {
        const latest = readStudent(readLocal(studentKey, [])).find(row =>
          row.assignment.id === current.assignment.id && row.code === current.code);
        if (!latest?.submittedAt) throw new Error("无法读取已提交作答。");
        downloadJSON("Allen-答卷-" + current.assignment.id + "-" + current.code, submissionFile(latest));
      } catch (error) {reportError(error, feedback);}
    }, "allen-button allen-button-small");
    const controls = el("div", undefined, "study-actions");
    controls.append(downloadControl);
    work.append(description, controls, feedback);
    for (const [i, {ref,question,result}] of graded.entries()) {
      const box = el("details", undefined, "classroom-review");
      const resultText = {correct: "答对", incorrect: "答错", invalid: "未答"}[result];
      box.append(el("summary", "第 " + (i + 1) + " 题 · " + question.skill + " · " + resultText));
      const solution = el("p");
      appendMath(solution, question.solution);
      box.append(solution, el("p", question.fix));
      if (result === "incorrect") {
        const label = el("label", "自评这道题的错因", "study-field");
        const select = el("select");
        for (const [value,text] of [["","暂不标注"], ...Object.entries(reasons)]) {
          const option = el("option", text);
          option.value = value;
          select.append(option);
        }
        select.value = current.causes[ref] ?? "";
        select.addEventListener("change", async () => {
          const chosen = select.value;
          downloadControl.disabled = true;
          try {
            await saveStudent(current, latest => {
              const causes = {...latest.causes};
              if (chosen) causes[ref] = chosen;
              else delete causes[ref];
              return {...latest, causes, updatedAt: Math.max(latest.updatedAt + 1, Date.now())};
            });
            show("错因已保存到答卷。", feedback);
          } catch (error) {reportError(error, feedback);}
          finally {downloadControl.disabled = false;}
        });
        label.append(select);
        box.append(label);
      }
      work.append(box);
    }
  }

  window.addEventListener("storage", event => {
    if (![teacherKey, studentKey, null].includes(event.key)) return;
    loadRecords();
    if (event.key !== studentKey) renderReports();
    if (event.key !== teacherKey) renderStudentHistory();
  });
  loadRecords();
  renderReports();
  renderStudentHistory();
  $("[data-class-content]").hidden = false;
}
