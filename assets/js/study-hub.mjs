import {sprintPanel} from "./sprint-ui.mjs";
import {checkinKey} from "./exam-plan.mjs";
import {mountQuestionImage} from "./catalog-content.mjs";
import {requestMath, renderMath} from "./math-renderer.mjs?v=study2";
import {appendMath as math} from "./question-math.mjs?v=3";
import {mountPracticePlot} from "./practice-plot.mjs?v=1";
import {dateKey, isDue, readReviews, reasons, reviewStorageKey, subjects} from "./study-state.mjs?v=2";
import {copyTaskText, recentTaskKey, taskFragment} from "./task-state.mjs?v=1";
import {changePapers, changePlan, challengePrefix, csvCell, dayDistance, durationText, readLocal, weekActivity,
  activityKey, favoritesKey, paperLogKey, planKey, practiceEvidence, sampleRefs, topicProgressPrefix, topicStats} from "./learning-progress.mjs?v=2";
import {indexQuestions, makeDiagnosis, currentStreak} from "./adaptive-study.mjs?v=3";
import {loadPracticeCatalog} from "./practice-catalog.mjs";
import {studyPath} from "./study-path.mjs";
import {loadMocks, mockEvidence, mockKey, scoreMock} from "./mock-state.mjs";
import {backupLimit, exportBackup, parseBackup, reminderCalendar, restoreBackup} from "./study-backup.mjs?v=4";

const page = document.querySelector("[data-study-hub]");
if (page) void startHub(page);

async function startHub(root) {
  const $ = selector => root.querySelector(selector);
  let topics;
  try {topics = await loadPracticeCatalog(root.dataset.catalog);}
  catch {
    const notice = $("[data-hub-status]");
    notice.textContent = "题库暂时无法读取。请刷新页面重试；本机学习记录已保留。";
    notice.hidden = false;
    return;
  }
  const notes = JSON.parse($("[data-hub-notes-source]").textContent) ?? {};
  const questions = indexQuestions(topics);
  const practice = new URL(root.dataset.practiceUrl, location.href);
  const status = $("[data-hub-status]");
  const examForm = $("[data-exam-form]");
  const planForm = $("[data-plan-form]");
  const planTitle = planForm.elements.namedItem("title");
  const paperForm = $("[data-paper-log-form]");
  const selected = new Set();
  const printArea = $("[data-hub-print]");
  let restorePrint = [];
  let snapshot;
  let currentDay;
  let report;
  let diagnosis = [];
  let mocks = {active: null, papers: []};
  let pathRows = [];
  const renderSprint = sprintPanel(root,topics,practiceUrl,root.dataset.mockUrl,practiceUrl,refresh);

  function node(tag, text, className) {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (className) el.className = className;
    return el;
  }

  function url(path) {
    return new URL(path.replace(/^\//, ""), new URL("../", practice)).href;
  }

  function practiceUrl(hash) {
    const target = new URL(practice);
    target.hash = hash;
    return target.href;
  }

  function link(label, href) {
    const el = node("a", label, "allen-text-link");
    el.href = href;
    return el;
  }

  function paperLabel(paper) {
    return paper.title + " · " + paper.score + " / " + paper.maximum + " · " + paper.minutes + " 分钟";
  }

  function itemButton(label, onClick) {
    const el = node("button", label, "study-minor");
    el.type = "button";
    el.addEventListener("click", onClick);
    return el;
  }

  function message(value) {
    status.hidden = false;
    status.textContent = value;
  }

  async function save(promise, success, after) {
    try {
      await promise;
      after?.();
      refresh();
      message(success);
    } catch {
      message("浏览器无法写入记录。请检查浏览器的存储设置后重试。");
    }
  }

  function recordId() {
    return globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);
  }

  function downloadFile(content, type, filename) {
    const address = URL.createObjectURL(new Blob(content, {type}));
    const download = node("a");
    download.href = address;
    download.download = filename;
    download.click();
    window.setTimeout(() => URL.revokeObjectURL(address), 1000);
  }

  function safeRec(key, fallback, normalize = value => value) {
    try { return normalize(readLocal(key, fallback)); }
    catch {
      message("有一类本地记录无法读取，其他功能仍可用。原记录已保留。");
      return fallback;
    }
  }

  function renderDiagnosis() {
    const totals = Object.fromEntries(["due","missed","assisted","unseen","correct"].map(kind =>
      [kind, diagnosis.filter(row => row.status === kind).length]));
    $("[data-diagnosis-totals]").textContent = "到期 " + totals.due + " · 待巩固 " + (totals.missed + totals.assisted)
      + " · 待测 " + totals.unseen + " · 已有独立答对记录 " + totals.correct;
    const resume = $("[data-mock-resume]");
    resume.textContent = mocks.active ? "继续上次小测" : "智能组卷与限时小测";
    const list = $("[data-diagnosis-list]");
    const rows = diagnosis.filter(row => row.status !== "correct").slice(0, 6);
    list.replaceChildren(...rows.map(row => {
      const item = node("li", undefined, "hub-row");
      const text = node("div");
      text.append(node("strong", row.question.skill), node("p", row.topic.title + " · " + row.explanation, "hub-muted"));
      const href = practiceUrl((row.status === "due" ? "review/" : "variant/") + row.ref);
      item.append(text, link(row.status === "due" ? "开始复做" : "练这道", href));
      return item;
    }));
    if (!rows.length) list.append(node("li", "今天的站内题已有独立答对记录。可用小测检验保持情况。", "hub-muted"));
  }

  function renderPath() {
    const course = $("[data-path-course]").value;
    pathRows = studyPath(diagnosis, topics, practiceUrl, new URL(root.dataset.mockUrl, location.href), course);
    $("[data-path-results]").replaceChildren(...pathRows.map(row => {
      const card = node("article", undefined, "hub-topic");
      const mastery = row.seen ? "最近独立答对 " + row.independent + "/" + row.seen : "该考点暂无答题证据";
      card.append(node("p", row.course, "practice-course"), node("h3", row.title), node("p", mastery),
        node("p", "覆盖 " + row.seen + "/" + row.total + " · 到期 " + row.due + " · 答错或跳过 " + row.wrong
          + " · 借助提示答对 " + row.assisted, "hub-muted"));
      const counts = Object.entries(row.reasons).map(([reason, count]) => (reasons[reason] ?? "") + " " + count);
      if (counts.length) card.append(node("p", "已记录的错因 " + counts.join(" · "), "hub-muted"));
      if (row.steps.length) {
        const steps = node("ol", undefined, "hub-path-steps");
        for (const step of row.steps) {
          const line = node("li");
          line.append(link(step.label, step.href), node("span", " · " + step.explanation, "hub-muted"));
          steps.append(line);
        }
        card.append(steps);
      }
      card.append(link("按这门课做考前小测", row.mock));
      return card;
    }));
  }

  function renderTopics() {
    const state = $("[data-topic-subject]").value;
    const cards = topics.filter(topic => !state || state === topic.subject).map(topic => {
      const card = node("article", undefined, "hub-topic");
      let saved;
      let unavailable = false;
      try {saved = readLocal(topicProgressPrefix + topic.id, {});}
      catch {unavailable = true;}
      const progress = topicStats(topic, saved);
      const meter = node("progress");
      meter.max = progress.total;
      meter.value = progress.attempted;
      meter.setAttribute("aria-label", topic.title + "已答题数");
      const accuracy = progress.attempted ? Math.round(100 * progress.correct / progress.attempted) + "%" : "—";
      const totals = unavailable ? "无法读取本地进度"
        : progress.attempted + "/" + progress.total + " 已交 · 正确率 " + accuracy
          + (progress.timed ? " · " + progress.timed + " 题计时共 " + durationText(progress.duration) : "");
      card.append(node("p", topic.course, "practice-course"), node("h3", topic.title),
        node("p", totals, "hub-muted"), meter);
      const quick = notes[topic.id];
      if (quick) {
        const details = node("details", undefined, "hub-note");
        const copy = node("p");
        math(copy, quick.note);
        details.append(node("summary", "考点与公式速览"), copy);
        card.append(details);
      }
      const actions = node("div", undefined, "hub-card-links");
      actions.append(link(progress.attempted === progress.total ? "看小结" : "做专题", practiceUrl(topic.id)));
      if (quick?.outline) actions.append(link("课程章节", url(quick.outline)));
      if (quick?.vocabulary) actions.append(link("词汇", url(quick.vocabulary)));
      if (quick?.lab || topic.lab) actions.append(link("做实验", url(quick?.lab ?? topic.lab)));
      if (topic.papers) actions.append(link("找官方真题", url(topic.papers)));
      const add = link("排入计划", "#my-plan");
      add.addEventListener("click", () => {
        planTitle.value = "练习 " + topic.title;
        planTitle.focus({preventScroll: true});
      });
      actions.append(add);
      card.append(actions);
      return card;
    });
    $("[data-hub-topics]").replaceChildren(...cards);
  }

  function renderToday() {
    const {reviews, plan, week} = snapshot;
    const today = dateKey();
    const due = reviews.filter(entry => isDue(entry, today));
    const tasks = plan.items.filter(item => !item.done && item.day <= today);
    const list = $("[data-hub-today]");
    list.replaceChildren();
    function add(text, href, label) {
      const li = node("li", text + " ");
      li.append(link(label, href));
      list.append(li);
    }
    const first = due.find(entry => entry.source && questions.has(entry.source.topic + "/" + entry.source.question));
    if (due.length) {
      add(due.length + " 道错题到期。", first ? practiceUrl("review/" + first.source.topic + "/" + first.source.question) : root.dataset.reviewUrl,
        first ? "先复做一道" : "打开错题本");
    } else add("今日没有到期错题。", root.dataset.reviewUrl, "查看复习队列");
    if (tasks.length) {
      add(tasks.length + " 项学习计划待完成。", "#my-plan", "看计划");
    } else {
      add("给今天选一个专题。", "#topic-progress", "看考点");
    }
    add("提交真题记录后可随周报导出。", "#paper-log", "记一次真题");
    const next = reviews.filter(entry => entry.next && entry.next > today).map(entry => entry.next).sort()[0];
    const active = week.filter(day => day.attempts > 0).length;
    const mockDates = new Set(mocks.papers.filter(paper => paper.finishedAt !== null)
      .map(paper => dateKey(new Date(paper.finishedAt))));
    const activity = safeRec(activityKey, {});
    const finishedToday = mocks.papers.filter(paper=>paper.finishedAt!==null && dateKey(new Date(paper.finishedAt))===today);
    const byCourse = new Map();
    for (const topic of topics) {
      const total = activity?.[today]?.[topic.id]?.attempts;
      byCourse.set(topic.course,(byCourse.get(topic.course) ?? 0)+(Number.isSafeInteger(total) ? total : 0));
    }
    for (const paper of finishedToday) {
      for (const course of new Set(paper.refs.map(ref=>questions.get(ref)?.topic.course).filter(Boolean))) {
        byCourse.set(course,(byCourse.get(course) ?? 0)+1);
      }
    }
    renderSprint({exam:plan.exam,today,diagnosis,byCourse,
      attempts:(week.find(row=>row.day===today)?.attempts ?? 0)+finishedToday.length});
    const recent = Array.from({length: 56}, (_, i) => {
      const day = dateKey(new Date(), i - 55);
      return {day, active: Object.values(activity?.[day] ?? {}).some(row => row?.attempts > 0) || mockDates.has(day)};
    });
    const streak = currentStreak(recent, today, dateKey(new Date(), -1));
    const days = recent.slice(-28).filter(row => row.active).length;
    $("[data-study-streak]").textContent = "连续学习 " + (streak === 56 ? "56+" : streak) + " 天 · 近 28 天活跃 " + days
      + " 天（提交专题或小测）" + (days >= 7 ? " · 已累计完成 7 天练习" : "");
    $("[data-due-next]").textContent = "过去七天练习 " + active + " 天"
      + (next ? " · 下个复习日 " + next : "");
  }

  function renderPlan() {
    const {plan} = snapshot;
    const countdown = $("[data-countdown]");
    const days = dayDistance(dateKey(), plan.exam);
    countdown.textContent = !Number.isFinite(days) ? "填写日期开始倒计时" : days > 0
      ? (plan.examName || "考试") + "还有 " + days + " 天" : days === 0
        ? (plan.examName || "考试") + "就在今天" : "考试日期已过 " + Math.abs(days) + " 天";
    const done = plan.items.filter(item => item.done).length;
    $("[data-plan-summary]").textContent = "已完成 " + done + "/" + plan.items.length;
    const list = $("[data-plan-list]");
    const items = [...plan.items].sort((a, b) => Number(a.done) - Number(b.done) || a.day.localeCompare(b.day));
    list.replaceChildren(...items.map(item => {
      const row = node("li", undefined, "hub-row");
      const title = node("label", undefined, "hub-check");
      const box = node("input");
      box.type = "checkbox";
      box.checked = item.done;
      box.addEventListener("change", () => save(changePlan(plan => ({...plan, items: plan.items.map(old =>
        old.id === item.id ? {...old, done: box.checked} : old)})), box.checked ? "已完成这项计划。" : "已改回待完成。"));
      title.append(box, node("span", item.title));
      const remove = itemButton("移除", () =>
        save(changePlan(plan => ({...plan, items: plan.items.filter(old => old.id !== item.id)})), "已移除事项。"));
      remove.setAttribute("aria-label", "移除计划 " + item.title);
      row.append(title, node("span", item.day, "hub-muted"), remove);
      return row;
    }));
    if (!items.length) list.append(node("li", "还没有学习事项。", "hub-muted"));
  }

  function renderFavorites() {
    const list = $("[data-favorite-list]");
    const displayed = snapshot.favorites.filter(ref => questions.has(ref));
    for (const ref of selected) if (!displayed.includes(ref)) selected.delete(ref);
    list.replaceChildren(...displayed.map(ref => {
      const {topic, question} = questions.get(ref);
      const row = node("div", undefined, "hub-row");
      const label = node("label", undefined, "hub-check");
      const input = node("input");
      input.type = "checkbox";
      input.checked = selected.has(ref);
      input.addEventListener("change", () => {
        if (input.checked) selected.add(ref);
        else selected.delete(ref);
        syncFavoriteActions();
      });
      label.append(input, node("span", topic.title + " · " + question.skill));
      row.append(label, link("查看", practiceUrl("variant/" + ref)));
      return row;
    }));
    if (!displayed.length) list.append(node("p", "收藏一道题后，它会显示在这里。", "hub-muted"));
    syncFavoriteActions();
  }

  function syncFavoriteActions() {
    const start = $("[data-favorite-start]");
    const fragment = taskFragment("我的收藏题单", [...selected]);
    start.hidden = !fragment;
    if (fragment) start.href = practiceUrl(fragment);
    else start.removeAttribute("href");
    for (const button of [$("[data-favorite-copy]"), $("[data-favorite-print]")]) button.disabled = !fragment;
  }

  function renderPapers() {
    const log = $("[data-paper-log]");
    log.replaceChildren(...[...snapshot.papers].sort((a, b) => b.day.localeCompare(a.day)).slice(0, 12).map(paper => {
      const row = node("li", undefined, "hub-row");
      const remove = itemButton("移除", () =>
        save(changePapers(entries => entries.filter(old => old.id !== paper.id)), "已移除真题训练记录。"));
      remove.setAttribute("aria-label", "移除真题记录 " + paper.title);
      row.append(node("span", paperLabel(paper)), node("time", paper.day, "hub-muted"), remove);
      return row;
    }));
    if (!snapshot.papers.length) log.append(node("li", "还没有真题记录。", "hub-muted"));
  }

  function makeReportBody() {
    const {week, plan, reviews, papers} = snapshot;
    const today = dateKey();
    const start = week[0].day;
    const weekPapers = papers.filter(paper => paper.day >= start && paper.day <= today);
    const weekMocks = mocks.papers.filter(paper => paper.finishedAt !== null && dateKey(new Date(paper.finishedAt)) >= start
      && dateKey(new Date(paper.finishedAt)) <= today).map(paper => ({paper, grade: scoreMock(paper, questions)}));
    const weak = diagnosis.filter(row => row.status !== "unseen" && row.status !== "correct").slice(0, 3);
    const totals = week.reduce((sum, day) => ({
      attempts: sum.attempts + day.attempts, correct: sum.correct + day.correct,
      durationMs: sum.durationMs + day.durationMs, replays: sum.replays + day.replays
    }), {attempts: 0, correct: 0, durationMs: 0, replays: 0});
    const due = reviews.filter(entry => isDue(entry, today)).length;
    const counts = Object.entries(reasons).map(([id, label]) =>
      [label, reviews.filter(entry => entry.reason === id).length]).filter(([, count]) => count);
    const next = plan.items.filter(item => !item.done).sort((a, b) => a.day.localeCompare(b.day)).slice(0, 3);
    const done = plan.items.filter(item => item.done).length;
    const accuracy = totals.attempts ? Math.round(totals.correct / totals.attempts * 100) + "%" : "—";
    const lead = "站内提交 " + totals.attempts + " 次 · 正确率 " + accuracy + " · 作答用时 "
      + durationText(totals.durationMs) + " · 复做 " + totals.replays + " 次";
    const detail = "真题 " + weekPapers.length + " 份 · 小测 " + weekMocks.length + " 份 · 到期错题 " + due + " 道 · 计划完成 " + done + "/" + plan.items.length;
    const reasonText = counts.length ? counts.map(([label, count]) => label + " " + count).join(" / ") : "暂无记录";
    const wrap = node("div", undefined, "hub-report-data");
    wrap.append(node("p", start + " 至 " + today, "hub-muted"), node("p", lead), node("p", detail));
    const chart = node("ul", undefined, "hub-chart");
    const peak = Math.max(1, ...week.map(day => day.attempts));
    chart.setAttribute("aria-label", "近七天每日作答次数");
    for (const day of week) {
      const col = node("li");
      const meter = node("progress");
      meter.max = peak;
      meter.value = day.attempts;
      meter.setAttribute("aria-label", day.day + " 作答 " + day.attempts + " 次");
      col.append(node("time", day.day.slice(5)), meter, node("span", String(day.attempts)));
      chart.append(col);
    }
    wrap.append(chart, node("p", "错题本归因汇总"), node("p", reasonText, "hub-muted"));
    if (weak.length) {
      const list = node("ul");
      for (const row of weak) list.append(node("li", row.question.skill + " · " + row.explanation));
      wrap.append(node("p", "建议下一次先练"), list);
    }
    if (weekMocks.length) {
      const list = node("ul");
      for (const {paper, grade} of weekMocks) list.append(node("li", dateKey(new Date(paper.finishedAt))
        + " 小测 " + grade.score + " / " + grade.total));
      wrap.append(node("p", "本周小测成绩"), list);
    }
    if (weekPapers.length) {
      const list = node("ul");
      for (const paper of weekPapers) list.append(node("li", paper.day + " " + paperLabel(paper)));
      wrap.append(node("p", "本周真题"), list);
    }
    if (next.length) {
      const list = node("ul");
      for (const item of next) list.append(node("li", item.day + " " + item.title));
      wrap.append(node("p", "接下来要做"), list);
    }
    report = {
      text: ["Allen智学 · 学习反馈", start + " 至 " + today, lead, detail, "错题本归因 " + reasonText,
        ...weekPapers.map(paper => paper.day + " " + paperLabel(paper)),
        ...weekMocks.map(({paper, grade}) => dateKey(new Date(paper.finishedAt)) + " 小测 " + grade.score + " / " + grade.total),
        ...weak.map(row => "建议先练 " + row.question.skill + " · " + row.explanation),
        ...next.map(item => "下一步 " + item.day + " " + item.title)].join("\n"),
      rows: [["类型", "日期", "内容", "提交或得分", "答对或满分", "用时分钟", "复做次数"],
        ...week.map(day => ["专题及复做", day.day, "", day.attempts, day.correct, (day.durationMs / 60000).toFixed(2), day.replays]),
        ...weekPapers.map(paper => ["真题", paper.day, paper.title, paper.score, paper.maximum, paper.minutes, ""]),
        ...weekMocks.map(({paper, grade}) => ["原创小测", dateKey(new Date(paper.finishedAt)), "", grade.score, grade.total,
          ((paper.finishedAt - paper.startedAt) / 60000).toFixed(2), ""]),
        ...weak.map(row => ["建议先练", today, row.question.skill + " · " + row.explanation, "", "", "", ""]),
        ...counts.map(([label, count]) => ["错因", today, label, count, "", "", ""]),
        ...next.map(item => ["下一步", item.day, item.title, "", "", "", ""])]
    };
    return wrap;
  }

  function refresh() {
    const basePlan = {exam: "", examName: "", items: []};
    let week;
    try { week = weekActivity(); }
    catch {
      message("最近学习记录无法读取。现有数据已保留。");
      week = Array.from({length: 7}, (_, i) => ({day: dateKey(new Date(), i - 6), attempts: 0, correct: 0, durationMs: 0, replays: 0}));
    }
    snapshot = {
      plan: safeRec(planKey, basePlan, value => {
        if (!value || !Array.isArray(value.items)) throw new TypeError("Invalid plan");
        return value;
      }),
      favorites: safeRec(favoritesKey, [], value => {
        if (!Array.isArray(value)) throw new TypeError("Invalid favorites");
        return value;
      }),
      reviews: safeRec(reviewStorageKey, [], readReviews),
      papers: safeRec(paperLogKey, [], value => {
        if (!Array.isArray(value)) throw new TypeError("Invalid papers");
        return value;
      }),
      week
    };
    try { mocks = loadMocks(topics); }
    catch {mocks = {active: null, papers: []}; message("小测记录无法读取，其他学习功能仍可用。");}
    const saved = new Map(topics.map(topic => [topic.id, safeRec(topicProgressPrefix + topic.id, {})]));
    let history = [];
    try { history = practiceEvidence(); }
    catch { /* An unreadable activity store should not hide saved practice or reviews. */ }
    diagnosis = makeDiagnosis(topics, saved, snapshot.reviews, [...history, ...mockEvidence(mocks, questions)]);
    currentDay = dateKey();
    renderDiagnosis();
    renderPath();
    renderToday();
    renderTopics();
    renderPlan();
    renderFavorites();
    renderPapers();
    $("[data-report-body]").replaceChildren(makeReportBody());
    $("[data-hub-content]").hidden = false;
  }

  async function print(title, content, plots = []) {
    printArea.replaceChildren(node("h1", title), node("p", "Allen智学 · " + dateKey()), content);
    printArea.setAttribute("aria-hidden", "false");
    root.dataset.printing = "true";
    restorePrint = plots.map(([host, graph]) => mountPracticePlot(host, graph, math));
    await Promise.race([requestMath().catch(() => {}), new Promise(resolve => setTimeout(resolve, 900))]);
    renderMath(printArea);
    requestAnimationFrame(() => requestAnimationFrame(() => window.print()));
  }

  window.addEventListener("afterprint", () => {
    for (const clean of restorePrint) clean();
    restorePrint = [];
    delete root.dataset.printing;
    printArea.setAttribute("aria-hidden", "true");
    printArea.replaceChildren();
  });

  examForm.addEventListener("submit", event => {
    event.preventDefault();
    const {exam, examName} = examForm.elements;
    save(changePlan(old => ({...old, exam: exam.value, examName: examName.value.trim()})), "考试倒计时已保存。");
  });

  planForm.addEventListener("submit", event => {
    event.preventDefault();
    const form = new FormData(planForm);
    const title = form.get("title").trim();
    if (!title) {message("请填写学习事项。"); return;}
    const entry = {id: recordId(), title, day: form.get("day"), done: false};
    save(changePlan(old => ({...old, items: [...old.items, entry]})), "学习计划已保存。", () => {
      planForm.reset();
      planForm.elements.namedItem("day").value = dateKey();
    });
  });

  const scoreInput = paperForm.elements.namedItem("score");
  for (const name of ["score", "maximum"]) {
    paperForm.elements.namedItem(name).addEventListener("input", () => scoreInput.setCustomValidity(""));
  }
  paperForm.addEventListener("submit", event => {
    event.preventDefault();
    const data = new FormData(paperForm);
    const title = data.get("title").trim();
    const score = Number(data.get("score")), maximum = Number(data.get("maximum"));
    if (!title) {message("请填写试卷名称。"); return;}
    if (score > maximum) {scoreInput.setCustomValidity("得分不能超过满分。"); scoreInput.reportValidity(); return;}
    const entry = {id: recordId(), title, day: data.get("day"), score, maximum, minutes: Number(data.get("minutes"))};
    save(changePapers(old => [...old, entry]), "真题记录已保存。", () => {
      paperForm.reset();
      paperForm.elements.namedItem("day").value = dateKey();
    });
  });

  $("[data-topic-subject]").addEventListener("change", renderTopics);
  $("[data-path-course]").addEventListener("change", renderPath);
  $("[data-path-print]").addEventListener("click", () => {
    const sheet = node("div");
    for (const row of pathRows) {
      const card = node("section");
      card.append(node("h2", row.title), node("p", row.course + " · 覆盖 " + row.seen + "/" + row.total
        + " · 独立答对 " + row.independent + " · 到期 " + row.due));
      if (row.steps.length) {
        const list = node("ol");
        for (const step of row.steps) list.append(node("li", step.label + " · " + step.explanation));
        card.append(list);
      }
      sheet.append(card);
    }
    void print("薄弱考点与复习路径", sheet);
  });
  $("[data-favorite-copy]").addEventListener("click", async () => {
    const fragment = taskFragment("我的收藏题单", Array.from(selected));
    if (!fragment) return;
    const address = practiceUrl(fragment);
    if (await copyTaskText(address)) message("题单链接已复制。");
    else message("复制未成功。可打开所选题目，再复制地址栏的链接。");
  });

  $("[data-favorite-print]").addEventListener("click", () => {
    const list = node("ol", undefined, "hub-print-questions");
    const plots = [];
    for (const ref of selected) {
      const {topic, question} = questions.get(ref);
      const row = node("li");
      row.append(node("h2", topic.title + " · " + question.skill));
      const prompt = node("p");
      math(prompt, question.en);
      row.append(prompt);
      mountQuestionImage(row, question.image, root.dataset.siteRoot);
      if (question.graph) {
        const chart = node("div", undefined, "hub-print-chart");
        plots.push([chart, question.graph]);
        row.append(chart);
      }
      for (const [index, choice] of (question.options ?? []).entries()) {
        const text = node("p");
        math(text, "ABCD"[index] + ". " + choice);
        row.append(text);
      }
      row.append(node("p", "答题区 ________________________________________", "hub-writing-space"));
      list.append(row);
    }
    print("原创练习 · 自选题单", list, plots);
  });

  $("[data-challenge-start]").addEventListener("click", () => {
    const subject = $("[data-challenge-subject]").value;
    const candidates = Array.from(questions).filter(([, {topic}]) => !subject || topic.subject === subject).map(([ref]) => ref);
    const name = (subjects[subject] ?? "综合") + "三题挑战 · " + new Date().toLocaleString("zh-CN", {hour12: false})
      + " · " + recordId().slice(-6);
    const fragment = taskFragment(name, sampleRefs(candidates, 3));
    if (!fragment) return;
    try {
      localStorage.setItem(challengePrefix + fragment, JSON.stringify({deadline: Date.now() + 8 * 60000}));
      localStorage.setItem(recentTaskKey, fragment);
      location.href = practiceUrl(fragment);
    } catch {message("无法保存倒计时。请允许本网站使用本地存储。");}
  });

  $("[data-report-copy]").addEventListener("click", async () => {
    if (await copyTaskText(report.text)) {message("课程反馈已复制。"); return;}
    const field = $("[data-copy-fallback]");
    field.value = report.text;
    field.hidden = false;
    field.focus();
    field.select();
  });
  $("[data-report-csv]").addEventListener("click", () => {
    downloadFile(["\uFEFF", report.rows.map(row => row.map(csvCell).join(",")).join("\r\n")],
      "text/csv;charset=utf-8", "Allen-学习周报-" + dateKey() + ".csv");
  });

  const backupStatus = $("[data-backup-status]");
  const backupFile = $("[data-study-file]");
  $("[data-study-export]").addEventListener("click", () => {
    try {
      const {backup, skipped} = exportBackup(topics);
      downloadFile([JSON.stringify(backup, null, 2)], "application/json", "Allen-学习备份-" + dateKey() + ".json");
      backupStatus.textContent = "已生成 " + backup.records.length + " 项备份。"
        + (skipped.length ? "有 " + skipped.length + " 项无法读取，本机原记录已保留。" : "");
    } catch { backupStatus.textContent = "无法读取本机学习数据。"; }
  });
  $("[data-study-import]").addEventListener("click", () => backupFile.click());
  backupFile.addEventListener("change", async () => {
    const file = backupFile.files[0];
    backupFile.value = "";
    if (!file) return;
    if (file.size > backupLimit) {
      backupStatus.textContent = "文件超过 2 MB，请选择 Allen智学 导出的学习备份。";
      return;
    }
    try {
      const restored = await restoreBackup(parseBackup(await file.text(), topics), topics);
      refresh();
      examForm.elements.namedItem("exam").value = snapshot.plan.exam;
      examForm.elements.namedItem("examName").value = snapshot.plan.examName;
      backupStatus.textContent = "已合并 " + restored + " 项学习数据。备份中未提交的小测会按备份里已保存的答案评分。";
    } catch { backupStatus.textContent = "备份格式无效或本机存储写入失败。现有记录已保留。"; }
  });
  $("[data-calendar-export]").addEventListener("click", () => {
    const calendar = reminderCalendar(snapshot.reviews, snapshot.plan);
    if (!calendar.count) {backupStatus.textContent = "还没有可导出的复习或考试日期。"; return;}
    downloadFile([calendar.text], "text/calendar;charset=utf-8", "Allen-复习日历.ics");
    backupStatus.textContent = "已导出 " + calendar.count + " 个日期。导入后可在日历中设置提醒。";
  });
  $("[data-report-print]").addEventListener("click", () =>
    print("学习周报", $("[data-report-body]").firstElementChild.cloneNode(true)));

  refresh();
  if (snapshot) {
    examForm.elements.namedItem("exam").value = snapshot.plan.exam;
    examForm.elements.namedItem("examName").value = snapshot.plan.examName;
  }
  planForm.elements.namedItem("day").value = paperForm.elements.namedItem("day").value = dateKey();
  const fromPaper = new URLSearchParams(location.search).get("paper");
  if (fromPaper) paperForm.elements.namedItem("title").value = fromPaper.slice(0, 100);
  window.addEventListener("storage", event => {
    if (event.key === null || [activityKey, favoritesKey, mockKey, paperLogKey, planKey, reviewStorageKey, checkinKey].includes(event.key)
      || event.key.startsWith(topicProgressPrefix)) refresh();
  });
  window.addEventListener("pageshow", refresh);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && dateKey() !== currentDay) refresh();
  });
  setInterval(() => {if (dateKey() !== currentDay) refresh();}, 60000);
}
