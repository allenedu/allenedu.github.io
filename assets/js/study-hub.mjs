import {mathReady, renderMath, setMath} from "./math-renderer.mjs?v=school3";
import {mountPracticePlot} from "./practice-plot.mjs?v=1";
import {dateKey, isDue, reasons, subjects} from "./study-state.mjs?v=2";
import {copyTaskText, recentTaskKey, taskFragment} from "./task-state.mjs?v=1";
import {changePapers, changePlan, challengePrefix, csvCell, dayDistance, durationText, readLocal,
  sampleRefs, studySnapshot, topicProgressPrefix, topicStats} from "./learning-progress.mjs";

const page = document.querySelector("[data-study-hub]");
if (page) startHub(page);

function startHub(root) {
  const $ = selector => root.querySelector(selector);
  const topics = JSON.parse($("[data-hub-topics-source]").textContent);
  const notes = JSON.parse($("[data-hub-notes-source]").textContent) ?? {};
  const questions = new Map(topics.flatMap(topic => topic.questions.map(question =>
    [topic.id + "/" + question.id, {topic, question}])));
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

  function node(tag, text, className) {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (className) el.className = className;
    return el;
  }

  function math(el, value) {
    el.replaceChildren(...value.split("$").map((part, index) => {
      if (index % 2 === 0) return document.createTextNode(part);
      const span = node("span", undefined, "allen-tex");
      setMath(span, part);
      if (!span.dataset.mathRendered) span.textContent = part;
      return span;
    }));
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
    const detail = "真题 " + weekPapers.length + " 份 · 到期错题 " + due + " 道 · 计划完成 " + done + "/" + plan.items.length;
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
        ...next.map(item => "下一步 " + item.day + " " + item.title)].join("\n"),
      rows: [["类型", "日期", "内容", "提交或得分", "答对或满分", "用时分钟", "复做次数"],
        ...week.map(day => ["专题及复做", day.day, "", day.attempts, day.correct, (day.durationMs / 60000).toFixed(2), day.replays]),
        ...weekPapers.map(paper => ["真题", paper.day, paper.title, paper.score, paper.maximum, paper.minutes, ""]),
        ...counts.map(([label, count]) => ["错因", today, label, count, "", "", ""]),
        ...next.map(item => ["下一步", item.day, item.title, "", "", "", ""])]
    };
    return wrap;
  }

  function refresh() {
    try {
      snapshot = studySnapshot();
    } catch {
      message("部分本地记录无法读取。请保留现有数据，检查浏览器是否允许存储。");
      return;
    }
    currentDay = dateKey();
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
    await Promise.race([mathReady.catch(() => {}), new Promise(resolve => setTimeout(resolve, 900))]);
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
    const file = new Blob(["\uFEFF", report.rows.map(row => row.map(csvCell).join(",")).join("\r\n")],
      {type: "text/csv;charset=utf-8"});
    const address = URL.createObjectURL(file);
    const download = node("a");
    download.href = address;
    download.download = "Allen-学习周报-" + dateKey() + ".csv";
    download.click();
    window.setTimeout(() => URL.revokeObjectURL(address), 1000);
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
  window.addEventListener("storage", refresh);
  window.addEventListener("pageshow", refresh);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && dateKey() !== currentDay) refresh();
  });
  setInterval(() => {if (dateKey() !== currentDay) refresh();}, 60000);
}
