import {printableReviews} from "./print-reviews.mjs";
import {clockText, dateKey, isDue, mergeReviews, newReview, readReviews, readTimer, reasons,
  remainingTime, resetTimer, reviewResult, reviewStorageKey, subjects, toggleTimer, withReviewLock} from "./study-state.mjs?v=2";

const normalize = value => value.normalize("NFKC").toLocaleLowerCase().trim();
const compact = value => value.replace(/[\s\p{P}\p{S}]/gu, "");
function matchesQuery(text, query) {
  const term = compact(query);
  return query.split(/\s+/).every(word => text.includes(word)) || Boolean(term && compact(text).includes(term));
}

function create(tag, className, content) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (content !== undefined) element.textContent = content;
  return element;
}

function textButton(label, onClick, className = "study-minor") {
  const button = create("button", className, label);
  button.type = "button";
  button.addEventListener("click", onClick);
  return button;
}

function startDirectory(root) {
  const form = root.querySelector("[data-paper-filters]");
  const {q, subject, system} = form.elements;
  const count = root.querySelector("[data-paper-count]");
  const empty = root.querySelector("[data-paper-empty]");
  const cards = Array.from(root.querySelectorAll("[data-paper-card]"), card => ({
    card,
    text: normalize(card.textContent + " " + card.dataset.keywords + " " + (subjects[card.dataset.subject] ?? ""))
  }));

  function filter(updateLink = true) {
    const query = normalize(q.value);
    let matches = 0;
    for (const {card, text} of cards) {
      const visible = (!subject.value || card.dataset.subject === subject.value)
        && (!system.value || card.dataset.system === system.value)
        && matchesQuery(text, query);
      card.hidden = !visible;
      if (visible) matches++;
    }
    count.textContent = "显示 " + matches + " / " + cards.length + " 个入口";
    empty.hidden = matches > 0;
    if (!updateLink) return;
    const url = new URL(location.href);
    for (const input of [q, subject, system]) {
      const value = input.value.trim();
      if (value) url.searchParams.set(input.name, value);
      else url.searchParams.delete(input.name);
    }
    history.replaceState(history.state, "", url);
  }

  function restoreFilters() {
    const query = new URLSearchParams(location.search);
    q.value = (query.get("q") ?? "").slice(0, 120);
    for (const select of [subject, system]) {
      const value = query.get(select.name);
      select.value = [...select.options].some(option => option.value === value) ? value : "";
    }
    filter(false);
  }

  q.maxLength = 120;
  q.addEventListener("input", () => filter());
  subject.addEventListener("change", () => filter());
  system.addEventListener("change", () => filter());
  form.addEventListener("submit", event => {event.preventDefault(); filter();});
  form.addEventListener("reset", event => {
    event.preventDefault();
    q.value = subject.value = system.value = "";
    filter();
    q.focus();
  });
  window.addEventListener("popstate", restoreFilters);
  form.hidden = false;
  restoreFilters();
}

function startExamDirectory(root) {
  const form = root.querySelector("[data-exam-filters]");
  const cards = [...root.querySelectorAll("[data-exam-card]")];
  const fields = [...form.querySelectorAll("input, select")];
  const more = root.querySelector("[data-exam-more]");
  let limit = 12;

  function render(updateUrl) {
    const query = normalize(form.elements.q.value);
    const filters = fields.filter(field => field.name !== "q" && field.value);
    let matched = 0;
    for (const card of cards) {
      const visible = filters.every(field => card.dataset[field.name] === field.value)
        && matchesQuery(normalize(card.dataset.search), query);
      if (visible) matched++;
      card.hidden = !visible || matched > limit;
    }
    more.hidden = matched <= limit;
    root.querySelector("[data-exam-count]").textContent = "显示 " + Math.min(matched, limit) + " / " + matched + " 份";
    root.querySelector("[data-exam-empty]").hidden = matched !== 0;
    if (!updateUrl) return;
    const url = new URL(location.href);
    for (const field of fields) {
      const key = "exam-" + field.name;
      if (field.value.trim()) url.searchParams.set(key, field.value.trim());
      else url.searchParams.delete(key);
    }
    history.replaceState(history.state, "", url);
  }

  function restore() {
    const params = new URLSearchParams(location.search);
    for (const field of fields) {
      const value = params.get("exam-" + field.name) ?? "";
      field.value = field instanceof HTMLSelectElement
        ? ([...field.options].some(option => option.value === value) ? value : "")
        : value.slice(0, 100);
    }
    limit = 12;
    render(false);
  }

  function resetLimit() {limit = 12; render(true);}
  form.addEventListener("input", resetLimit);
  form.addEventListener("change", resetLimit);
  form.addEventListener("submit", event => {event.preventDefault(); resetLimit();});
  form.addEventListener("reset", event => {
    event.preventDefault();
    for (const field of fields) field.value = "";
    resetLimit();
  });
  more.addEventListener("click", () => {limit += 12; render(false);});
  window.addEventListener("popstate", restore);
  form.hidden = false;
  restore();
}

function startTimer(root) {
  const key = "allen-practice-timer-v1";
  const $ = selector => root.querySelector(selector);
  const clock = $("[data-clock]");
  const progress = $("[data-timer-progress]");
  const phase = $("[data-timer-phase]");
  const status = $("[data-timer-status]");
  const minutes = $("[data-timer-minutes]");
  const action = $("[data-timer-action]");
  const reset = $("[data-timer-reset]");
  const presets = Array.from(root.querySelectorAll("[data-timer-preset]"));
  const labels = {idle: ["准备开始", "开始计时"], running: ["计时中", "暂停"],
    paused: ["已暂停", "继续计时"], done: ["练习结束", "再计一次"]};
  const finished = "时间到。可以对照评分标准，把丢分的题记入错题本。";
  let timer = resetTimer();
  let persist = true;
  let interval;

  function loadState() {
    if (!persist) return;
    try {
      timer = readTimer(JSON.parse(localStorage.getItem(key)));
    } catch {
      persist = false;
    }
  }

  function save() {
    if (persist) {
      try {localStorage.setItem(key, JSON.stringify(timer));}
      catch {persist = false;}
    }
    if (!persist) status.textContent = "计时器可继续使用，刷新后需要重新开始。";
  }

  function tick() {
    const remaining = remainingTime(timer);
    if (timer.phase === "running" && !remaining) {
      timer = readTimer(timer);
      status.textContent = finished;
      save();
      display();
      return;
    }
    const text = clockText(remaining);
    if (clock.textContent !== text) clock.textContent = text;
    progress.value = 100 * (1 - remaining / (timer.minutes * 60000));
  }

  function display() {
    clearInterval(interval);
    phase.textContent = labels[timer.phase][0];
    action.textContent = labels[timer.phase][1];
    minutes.value = timer.minutes;
    const locked = timer.phase === "running" || timer.phase === "paused";
    minutes.disabled = locked;
    for (const button of presets) {
      button.disabled = locked;
      button.setAttribute("aria-pressed", String(timer.minutes === Number(button.dataset.timerPreset)));
    }
    tick();
    if (timer.phase === "running") interval = window.setInterval(tick, 250);
  }

  function useMinutes(value) {
    minutes.setCustomValidity("");
    timer = resetTimer(value);
    status.textContent = "";
    save();
    display();
  }

  for (const button of presets) button.addEventListener("click", () => useMinutes(Number(button.dataset.timerPreset)));
  minutes.addEventListener("input", () => minutes.setCustomValidity(""));
  minutes.addEventListener("change", () => {
    if (!minutes.checkValidity() || !minutes.value) return;
    useMinutes(minutes.valueAsNumber);
  });
  action.addEventListener("click", () => {
    if (!minutes.disabled && (!minutes.value || !minutes.checkValidity())) {
      if (!minutes.value) minutes.setCustomValidity("请输入 1 到 240 之间的分钟数。");
      minutes.reportValidity();
      return;
    }
    timer = toggleTimer(timer);
    status.textContent = timer.phase === "done" ? finished : "";
    save();
    display();
  });
  reset.addEventListener("click", () => useMinutes(timer.minutes));
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && timer.phase === "running") tick();
  });
  window.addEventListener("storage", event => {
    if (event.key === key || event.key === null) {loadState(); display();}
  });
  loadState();
  display();
}

function startReviews(root) {
  const key = reviewStorageKey;
  const $ = selector => root.querySelector(selector);
  const list = $("[data-review-list]");
  const editor = $("[data-review-editor]");
  const editorLabel = $("[data-editor-label]");
  const form = $("[data-review-form]");
  const {title, subject, reason, note} = form.elements;
  const search = $("[data-review-search]");
  const reasonFilter = $("[data-review-reason]");
  const empty = $("[data-review-empty]");
  const status = $("[data-review-status]");
  const exportButton = $("[data-review-export]");
  const fileField = $("[data-review-file]");
  const filters = Array.from(root.querySelectorAll("[data-review-filter]"));
  const dateFormat = new Intl.DateTimeFormat("zh-CN", {month:"long", day:"numeric"});
  let entries = [], visible = [], filter = "all", editing = null, today = dateKey(), persist = true;
  printableReviews(root,()=>visible);

  function loadEntries() {
    if (!persist) return;
    try {
      entries = mergeReviews([], readReviews(JSON.parse(localStorage.getItem(key) || "[]")));
    } catch {
      persist = false;
      status.textContent = "当前浏览器无法读取已保存的记录。可以导入备份，或继续使用本次页面。";
    }
  }

  function saveEntries(next) {
    entries = next;
    if (!persist) return false;
    try {localStorage.setItem(key, JSON.stringify(entries)); return true;}
    catch {persist = false; return false;}
  }

  function dateLabel(date) {
    if (date === null) return "已掌握";
    if (date === today) return "今天复习";
    const label = dateFormat.format(new Date(date + "T00:00:00"));
    return (date < today ? "已逾期 · " : "下次复习 · ") + label;
  }

  function setFilter(value) {
    filter = value;
    for (const target of filters) target.setAttribute("aria-pressed", String(target.dataset.reviewFilter === value));
  }

  function closeEditor() {
    editing = null;
    form.reset();
    title.setCustomValidity("");
    editorLabel.textContent = "记一道错题";
    editor.open = false;
  }

  function openEditor(entry) {
    editing = entry;
    editorLabel.textContent = "编辑错题";
    title.value = entry.title;
    subject.value = entry.subject;
    reason.value = entry.reason;
    note.value = entry.note;
    editor.open = true;
    title.focus();
  }

  function mutate(transform, after) {
    const apply = () => {
      loadEntries();
      const change = transform(entries);
      if (!change) {
        status.textContent = "记录已更新，请根据当前列表重新操作。";
        render();
        return;
      }
      const saved = saveEntries(change.records);
      after?.();
      render();
      status.textContent = change.message + (saved ? "" : " 记录只保留在当前页面，请导出备份。");
    };
    withReviewLock(apply).catch(() => {status.textContent = "操作未完成，请再试一次。";});
  }

  function grade(entry, passed) {
    mutate(current => {
      const record = current.find(item => item.id === entry.id);
      if (!record || record.updatedAt !== entry.updatedAt) return null;
      const revised = reviewResult(record, passed);
      return {records: current.map(item => item.id === revised.id ? revised : item),
        message: revised.next === null ? "已标为掌握。" : "已安排在 " + dateFormat.format(new Date(revised.next + "T00:00:00")) + " 复做。"};
    }, () => list.focus({preventScroll: true}));
  }

  function remove(entry) {
    if (!window.confirm("删除「" + entry.title + "」这道错题？")) return;
    mutate(current => {
      if (!current.some(item => item.id === entry.id && item.updatedAt === entry.updatedAt)) return null;
      return {records: current.filter(item => item.id !== entry.id), message: "已删除这条记录。"};
    }, () => list.focus({preventScroll: true}));
  }

  function makeCard(entry) {
    const card = create("article", "study-record");
    const header = create("div", "study-record-head");
    const label = create("span", "study-tag", dateLabel(entry.next));
    if (isDue(entry, today)) label.classList.add("study-tag-due");
    header.append(create("h3", "", entry.title), label);
    const detail = create("details", "study-record-notes");
    detail.append(create("summary", "", "看错因与提示"),
      create("p", "study-note", entry.note || "还没有记录提示。"));
    const actions = create("div", "study-actions");
    if (entry.source && root.dataset.practiceUrl) {
      const replay = create("a", "study-minor study-success", "复做原题");
      replay.href = root.dataset.practiceUrl + "#review/" + entry.source.topic + "/" + entry.source.question;
      actions.append(replay);
    }
    if (entry.next === null) actions.append(textButton("重新加入复习", () => grade(entry, false)));
    else actions.append(textButton("独立做对", () => grade(entry, true), "study-minor study-success"),
      textButton("仍需再练", () => grade(entry, false)));
    actions.append(textButton("编辑", () => openEditor(entry)));
    const noteActions = create("div", "study-actions");
    noteActions.append(textButton("删除这道错题", () => remove(entry)));
    detail.append(noteActions);
    const progress = entry.next !== null && entry.streak > 0 ? " · 已独立做对 " + entry.streak + " 次" : "";
    card.append(header, create("p", "study-record-meta", subjects[entry.subject] + " · " + reasons[entry.reason] + progress), detail, actions);
    return card;
  }

  function render() {
    today = dateKey();
    const query = normalize(search.value);
    const view = entries.filter(entry => (filter === "all" || (filter === "due" && isDue(entry, today))
      || (filter === "mastered" && entry.next === null))
      && (!reasonFilter.value || reasonFilter.value === entry.reason)
      && matchesQuery(normalize([entry.title, entry.note, reasons[entry.reason], subjects[entry.subject]].join(" ")), query));
    view.sort((a, b) => (a.next ?? "9999-12-31").localeCompare(b.next ?? "9999-12-31") || b.updatedAt - a.updatedAt);
    $("[data-due-count]").textContent = "待复习 " + entries.filter(item => isDue(item, today)).length + " 题";
    visible = view;
    $("[data-review-print]").disabled = !visible.length;
    list.replaceChildren(...view.map(makeCard));
    empty.hidden = view.length > 0;
    empty.textContent = entries.length === 0 ? "错题本还是空的。记一道你下次想独立做对的题。"
      : query || reasonFilter.value ? "没有找到匹配的错题。"
      : filter === "due" ? "今天的待复习题已清空。" : "还没有标为已掌握的题。";
    exportButton.disabled = !entries.length;
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    const cleanTitle = title.value.trim();
    if (!cleanTitle) {title.setCustomValidity("请填写题号或知识点。"); title.reportValidity(); return;}
    const fields = {title: cleanTitle, subject: subject.value, reason: reason.value, note: note.value.trim()};
    const before = editing;
    mutate(current => {
      if (before) {
        const old = current.find(entry => entry.id === before.id);
        if (!old || old.updatedAt !== before.updatedAt) return null;
        const edited = {...old, ...fields, updatedAt: Math.max(Date.now(), old.updatedAt + 1)};
        return {records: current.map(entry => entry.id === before.id ? edited : entry), message: "错题已更新。"};
      }
      const makeId = globalThis.crypto?.randomUUID?.() ?? (Date.now().toString(36) + "-" + Math.random().toString(36).slice(2));
      return {records: [...current, newReview(fields, makeId)], message: "已保存。明天可以按计划重做。"};
    }, () => {closeEditor(); setFilter("all"); search.value = ""; editorLabel.focus();});
  });
  title.addEventListener("input", () => title.setCustomValidity(""));
  $("[data-editor-cancel]").addEventListener("click", () => {closeEditor(); editorLabel.focus();});
  for (const button of filters) button.addEventListener("click", () => {setFilter(button.dataset.reviewFilter); render();});
  search.addEventListener("input", render);
  reasonFilter.addEventListener("change", render);
  exportButton.addEventListener("click", () => {
    const filename = "Allen-错题备份-" + dateKey() + ".json";
    const blob = new Blob([JSON.stringify({version: 1, entries}, null, 2)], {type: "application/json;charset=utf-8"});
    const link = create("a");
    link.download = filename;
    link.href = URL.createObjectURL(blob);
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    status.textContent = "已生成 " + entries.length + " 道错题的备份。";
  });
  $("[data-review-import]").addEventListener("click", () => fileField.click());
  fileField.addEventListener("change", async () => {
    const file = fileField.files[0];
    fileField.value = "";
    if (!file) return;
    let incoming;
    try {
      const backup = JSON.parse(await file.text());
      if (backup.version !== 1) throw new TypeError("Unexpected backup version");
      incoming = readReviews(backup.entries);
    } catch {
      status.textContent = "无法读取备份，请选择由错题本导出的 JSON 文件。";
      return;
    }
    mutate(current => ({records: mergeReviews(current, incoming), message: "备份已合并，保留每道题较新的记录。"}),
      () => {setFilter("all"); search.value = "";});
  });
  window.addEventListener("storage", event => {
    if (event.key === key || event.key === null) {loadEntries(); render();}
  });
  document.addEventListener("visibilitychange", () => {if (!document.hidden && dateKey() !== today) render();});
  window.setInterval(() => {if (dateKey() !== today) render();}, 60000);
  const paper = new URLSearchParams(location.search).get("paper");
  if (paper) {
    editor.open = true;
    title.value = paper.slice(0, 86) + " 第__题";
  }
  loadEntries();
  render();
}

const directory = document.querySelector("[data-paper-directory]");
if (directory) startDirectory(directory);
const workspace = document.querySelector("[data-study-workspace]");
if (workspace) {
  startTimer(workspace.querySelector("[data-study-timer]"));
  startReviews(workspace.querySelector("[data-study-review]"));
  workspace.hidden = false;
  const anchor = document.getElementById(location.hash.slice(1));
  if (anchor && workspace.contains(anchor)) anchor.scrollIntoView();
}

const examDirectory = document.querySelector("[data-exam-directory]");
if (examDirectory) startExamDirectory(examDirectory);
