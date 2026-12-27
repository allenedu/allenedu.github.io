import {copyTaskText} from "./task-state.mjs?v=1";
import {newReview, readReviews, reasons, reviewStorageKey, subjects, withReviewLock} from "./study-state.mjs?v=2";
import {blankPaperRow, maxPapers, maxQuestions, paperBookKey, paperMistakeId, paperReport, paperTitle,
  pointsText, readPaperBook, reasonText, rowTitle, scorePaper} from "./paper-review-state.mjs?v=1";

const page = document.querySelector("[data-paper-review]");
const $ = selector => page.querySelector(selector);
const example = JSON.parse($("[data-paper-example]").textContent);
const picker = $("[data-paper-select]");
const createForm = $("[data-paper-create]");
const title = $("[data-paper-title]");
const newButton = $("[data-paper-new]");
const addButton = $("[data-paper-add]");
const rows = $("[data-paper-rows]");
const priority = $("[data-paper-priority]");
const report = $("[data-paper-report-text]");
const advice = {
  concept: ["先重做失分最多的一题，写出用到的公式和成立条件。", "查公式和易错点", "revision/"],
  reading: ["先圈出题目要你求的量，再标出范围、方向或限制条件。", "练题干与作答步骤", "written/"],
  calculation: ["用另一种方法核算一次，逐行检查符号、单位和取整。", "找同类题再练", "practice/"],
  steps: ["用空白纸重写关键推导，对照评分标准检查依据和结论。", "看完整作答示范", "written/"],
  time: ["给复做设定时限，试试先拿能写出的步骤分，再回头处理卡住的题。", "打开做题计时器", "portfolio/#practice-timer"],
  other: ["对照评分标准，标出第一个偏离正确解法的步骤。", "看错题复习方法", "portfolio/#study-methods"],
  "": ["先对照评分标准，为失分最多的题选择一个主要错因。", "", ""]
};

let storageAvailable = true;
let book = readPaperBook(null);
let current = example;
let score;

function element(tag, attrs = {}, text) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  if (text !== undefined) node.textContent = text;
  return node;
}

function showMessage(node, text) {
  node.textContent = text;
  node.hidden = !text;
}

function storageFailed() {
  storageAvailable = false;
  $("[data-paper-storage]").textContent = "浏览器暂时无法保存。可以先复制复盘小结。";
}

function readBook() {
  if (storageAvailable) {
    try { return readPaperBook(JSON.parse(localStorage.getItem(paperBookKey) || "null")); }
    catch { storageFailed(); }
  }
  return book;
}

function updateBook(change) {
  const update = () => {
    book = readBook();
    const changed = change(book);
    if (changed && storageAvailable) {
      try { localStorage.setItem(paperBookKey, JSON.stringify(book)); }
      catch { storageFailed(); }
    }
    return changed;
  };
  return navigator.locks ? navigator.locks.request(paperBookKey, update) : Promise.resolve(update());
}

const findPaper = (state, id) => state.papers.find(paper => paper.id === id);
const id = () => crypto.randomUUID().replaceAll("-", "");

function editPaper(change) {
  const draft = current;
  change(draft);
  return updateBook(state => {
    const paper = findPaper(state, draft.id);
    if (!paper) return false;
    if (paper !== draft) change(paper);
    return true;
  });
}

const editRow = (row, key, value) => editPaper(paper => {
  const target = paper.rows.find(item => item.id === row.id);
  if (target) target[key] = value;
});

function fillSelect(select, choices) {
  select.replaceChildren(...choices.map(([value, text]) => element("option", {value}, text)));
}

function renderPicker() {
  const options = book.papers.map(paper => [paper.id, paperTitle(paper)]);
  if (current.id !== "example") {
    const index = options.findIndex(([key]) => key === current.id);
    if (index >= 0) options[index][1] = paperTitle(current);
  }
  fillSelect(picker, [["example", "查看复盘示例"], ...options]);
  picker.value = current.id;
}

function toggleCreate(open, focus = true) {
  createForm.hidden = !open;
  newButton.setAttribute("aria-expanded", String(open));
  if (open) createForm.elements.title.focus();
  else if (focus) newButton.focus();
}

function renderHeader() {
  const demo = current.id === "example";
  title.textContent = paperTitle(current);
  $("[data-paper-context]").textContent = (demo ? "演示数据 · " : "") + subjects[current.subject];
  $("[data-paper-instructions]").textContent = demo ? "这份示例演示如何从批改记录找出复做顺序。"
    : "未批改的题先留空，已经批了零分就填 0。大题可拆成 2(a)、2(b) 分开录入。";
  $("[data-paper-settings]").hidden = demo;
  $("[data-paper-edit-title]").value = current.title;
  $("[data-paper-edit-subject]").value = current.subject;
  $("[data-paper-storage]").hidden = demo;
  addButton.hidden = demo;
  addButton.disabled = current.rows.length >= maxQuestions;
}

function makeRow(row, index) {
  const demo = current.id === "example";
  const item = element("li", {class: "paper-review-row"});
  for (const [key, labelText] of [["label", "题号"], ["max", "满分"], ["earned", "得分"], ["reason", "主要错因"]]) {
    const field = element(demo ? "div" : "label", {class: "paper-review-cell"});
    field.append(element("span", {class: "paper-review-cell-label"}, labelText));
    let input;
    if (demo) {
      input = element("span", {class: "paper-review-demo"}, key === "reason" ? (row.reason ? reasonText(row.reason) : "—") : row[key]);
    } else {
      const accessibleName = "第 " + (index + 1) + " 行 " + labelText;
      const attrs = {"aria-label": accessibleName, "data-paper-field": key};
      if (key === "reason") {
        input = element("select", attrs);
        fillSelect(input, [["", "选择错因"], ...Object.entries(reasons)]);
      } else {
        input = element("input", {...attrs, type: "text", maxlength: key === "label" ? "16" : "12", autocomplete: "off"});
        if (key !== "label") input.inputMode = "decimal";
      }
      input.value = row[key];
      input.addEventListener(key === "reason" ? "change" : "input", () => {
        editRow(row, key, input.value);
        renderResults();
      });
    }
    field.append(input);
    item.append(field);
  }
  if (!demo) {
    const remove = element("button", {type: "button", class: "paper-review-remove", "aria-label": "移除第 " + (index + 1) + " 行"}, "×");
    remove.addEventListener("click", async () => {
      if ((row.max || row.earned || row.note || row.reason) && !window.confirm("移除这一行的批改记录？")) return;
      const paperId = current.id;
      await updateBook(state => {
        const sheet = findPaper(state, paperId);
        if (!sheet) return false;
        sheet.rows = sheet.rows.filter(entry => entry.id !== row.id);
        return true;
      });
      if (current.id !== paperId) return;
      current = findPaper(book, paperId) ?? example;
      renderSheet();
      (rows.children[Math.min(index, rows.children.length - 1)]?.querySelector("input") ?? addButton).focus();
    });
    item.append(remove);
  }
  return item;
}

function renderSheet() {
  renderPicker();
  renderHeader();
  rows.replaceChildren(...current.rows.map(makeRow));
  $("[data-paper-empty]").hidden = current.rows.length > 0;
  renderResults();
}

function renderValidation() {
  const problems = [];
  for (const item of score.rows) {
    const row = rows.children[item.index];
    if (!row) continue;
    for (const [field, invalid] of [["max", item.wrongMax], ["earned", item.wrongEarned]]) {
      row.querySelector('[data-paper-field="' + field + '"]')?.setAttribute("aria-invalid", String(invalid));
    }
    if (item.wrongMax || item.wrongEarned) problems.push(rowTitle(item.row, item.index));
  }
  const labels = problems.slice(0, 5).join("、") + (problems.length > 5 ? " 等" : "");
  showMessage($("[data-paper-validation]"), problems.length
    ? "请核对题号 " + labels + "。满分须大于 0，得分须在零到满分之间，最多填两位小数。" : "");
}

function renderBreakdown() {
  $("[data-paper-points]").textContent = score.marked ? pointsText(score.earned) + " / " + pointsText(score.possible) : "—";
  $("[data-paper-count]").textContent = score.marked + " / " + score.rows.length + " 题";
  const insight = !score.marked ? "录入一题的满分和得分，即可查看失分。"
    : score.lost > 0 ? "已批题目共失 " + pointsText(score.lost) + " 分。"
    : "目前已批的题都拿到了满分。";
  $("[data-paper-insight]").textContent = insight;
  $("[data-paper-bars]").replaceChildren(...score.reasonsByLoss.map(([reason, lost]) => {
    const item = element("li", {class: "paper-review-bar"});
    const heading = element("div");
    heading.append(element("span", {}, reasonText(reason)), element("strong", {}, pointsText(lost) + " 分"));
    const meter = element("span", {class: "paper-review-track", "aria-hidden": "true", "data-uncategorized": String(!reason)});
    const ink = element("span");
    ink.style.width = (100 * lost / score.lost) + "%";
    meter.append(ink);
    item.append(heading, meter);
    return item;
  }));
  const highest = score.reasonsByLoss[0];
  $("[data-paper-next]").hidden = !highest;
  if (highest) {
    const [message, label, path] = advice[highest[0]];
    const link = $("[data-paper-advice-link]");
    $("[data-paper-advice]").textContent = message;
    link.hidden = !path;
    link.textContent = label;
    if (path) link.href = new URL(path, new URL(page.dataset.base, location.href)).href;
  }
}

const reviews = () => readReviews(JSON.parse(localStorage.getItem(reviewStorageKey) || "[]"));

function markSaved(button, saved) {
  button.textContent = saved ? "已加入错题本" : "加入错题本";
  button.setAttribute("aria-label", button.dataset.paperQuestion + button.textContent);
  button.disabled = saved;
}

function refreshSaved() {
  let saved;
  try { saved = new Set(reviews().map(review => review.id)); }
  catch { return; }
  for (const button of priority.querySelectorAll("[data-paper-review-id]")) {
    markSaved(button, saved.has(button.dataset.paperReviewId));
  }
}

async function saveMistake(sheet, item, button) {
  const status = $("[data-paper-review-status]");
  const key = paperMistakeId(sheet, item.row);
  button.disabled = true;
  try {
    const added = await withReviewLock(() => {
      const notes = reviews();
      if (notes.some(note => note.id === key)) return false;
      const reminder = item.row.note.trim() || "对照评分标准找出第一次失分的步骤，再独立重做。";
      const label = " · 第 " + rowTitle(item.row, item.index) + " 题";
      notes.push(newReview({title: paperTitle(sheet).slice(0, 100 - label.length) + label,
        subject: sheet.subject, reason: item.row.reason || "other",
        note: "本次得分 " + pointsText(item.earned) + " / " + pointsText(item.max) + "。\n" + reminder}, key));
      localStorage.setItem(reviewStorageKey, JSON.stringify(notes));
      return true;
    });
    markSaved(button, true);
    showMessage(status, added ? "已安排明天独立复做。" : "这道题已在错题本里。");
  } catch {
    button.disabled = false;
    showMessage(status, "暂时无法写入错题本，可以复制复盘小结。");
  }
}

function renderPriority() {
  const demo = current.id === "example";
  const opened = new Set([...priority.querySelectorAll("details[open]")].map(item => item.dataset.paperItem));
  const firstRender = !priority.children.length;
  $("[data-paper-priority-help]").textContent = score.losses.length ? "按失分从多到少排列。展开题号，写下重做时要做的第一步。"
    : "录入有失分的题后，这里会按失分排列复做顺序。";
  priority.replaceChildren(...score.losses.map((item, index) => {
    const {row, index: rowIndex, lost} = item;
    const label = "第 " + rowTitle(row, rowIndex) + " 题";
    const card = element("details", {"data-paper-item": row.id, class: "paper-review-item"});
    card.open = (firstRender && index === 0) || opened.has(row.id);
    const summary = element("summary");
    summary.append(element("strong", {}, label), element("span", {}, reasonText(row.reason)),
      element("span", {class: "paper-review-lost"}, "失 " + pointsText(lost) + " 分"));
    card.append(summary);
    if (demo) card.append(element("p", {class: "paper-review-help"}, row.note));
    else {
      const field = element("label", {class: "paper-review-field"});
      const note = element("textarea", {rows: "2", maxlength: "240", "aria-label": label + "复做提醒",
        placeholder: "例如 先画受力图，标出方向，再列方程。"});
      note.value = row.note;
      note.addEventListener("input", () => {
        editRow(row, "note", note.value);
        renderReport();
      });
      field.append(element("span", {}, "复做提醒"), note);
      const save = element("button", {type: "button", class: "paper-review-button", "aria-label": label + "加入错题本",
        "data-paper-question": label, "data-paper-review-id": paperMistakeId(current, row)}, "加入错题本");
      save.addEventListener("click", () => saveMistake(current, item, save));
      card.append(field, save);
    }
    return card;
  }));
  if (!demo) refreshSaved();
}

function renderReport() {
  $("[data-paper-report]").hidden = !score.marked;
  report.value = score.marked ? paperReport(current, score) : "";
  $("[data-paper-copy-status]").textContent = "";
}

function renderResults() {
  score = scorePaper(current);
  renderValidation();
  renderBreakdown();
  renderPriority();
  renderReport();
}

function openPaper(paper, focus = true) {
  current = paper;
  priority.replaceChildren();
  $("[data-paper-settings]").open = false;
  $("[data-paper-report]").open = false;
  showMessage($("[data-paper-review-status]"), "");
  renderSheet();
  if (focus) title.focus();
}

for (const select of page.querySelectorAll("[data-paper-subjects]")) fillSelect(select, Object.entries(subjects));
const announcement = $("[data-paper-announcement]");
newButton.addEventListener("click", () => {
  showMessage(announcement, "");
  toggleCreate(createForm.hidden);
});
$("[data-paper-cancel]").addEventListener("click", () => toggleCreate(false));
picker.addEventListener("change", async () => {
  const selected = picker.value;
  await updateBook(state => {
    state.active = findPaper(state, selected) ? selected : "example";
    return true;
  });
  toggleCreate(false, false);
  showMessage(announcement, "");
  openPaper(findPaper(book, book.active) ?? example);
});

createForm.addEventListener("submit", async event => {
  event.preventDefault();
  const values = new FormData(createForm);
  const name = values.get("title").trim();
  const count = Number(values.get("count"));
  if (!name) {
    showMessage(announcement, "请输入试卷名称。");
    createForm.elements.title.focus();
    return;
  }
  if (!Number.isInteger(count) || count < 1 || count > maxQuestions) return;
  const paper = {id: id(), title: name, subject: values.get("subject"),
    rows: Array.from({length: count}, (_, index) => blankPaperRow(id(), String(index + 1)))};
  const created = await updateBook(state => {
    if (state.papers.length >= maxPapers) return false;
    state.papers.unshift(paper);
    state.active = paper.id;
    return true;
  });
  if (!created) {
    showMessage(announcement, "已保存 " + maxPapers + " 份试卷。可以先复制旧卷小结，再删去一份旧记录。");
    return;
  }
  createForm.reset();
  toggleCreate(false, false);
  showMessage(announcement, "");
  openPaper(paper);
});

addButton.addEventListener("click", async () => {
  const paperId = current.id;
  const added = await updateBook(state => {
    const sheet = findPaper(state, paperId);
    if (!sheet || sheet.rows.length >= maxQuestions) return false;
    const labels = new Set(sheet.rows.map(row => row.label.trim()));
    let next = sheet.rows.length + 1;
    while (labels.has(String(next))) next++;
    sheet.rows.push(blankPaperRow(id(), String(next)));
    return true;
  });
  if (!added || current.id !== paperId) return;
  current = findPaper(book, paperId);
  renderSheet();
  rows.lastElementChild.querySelector("input").focus();
});

$("[data-paper-edit-title]").addEventListener("change", event => {
  const name = event.target.value.trim();
  editPaper(paper => { paper.title = name; });
  renderHeader();
  renderPicker();
  renderReport();
});
$("[data-paper-edit-subject]").addEventListener("change", event => {
  const subject = event.target.value;
  editPaper(paper => { paper.subject = subject; });
  renderHeader();
  renderReport();
});

$("[data-paper-delete]").addEventListener("click", async () => {
  if (!window.confirm("删除「" + paperTitle(current) + "」的复盘记录？")) return;
  const paperId = current.id;
  await updateBook(state => {
    state.papers = state.papers.filter(item => item.id !== paperId);
    if (state.active === paperId) state.active = "example";
    return true;
  });
  openPaper(findPaper(book, book.active) ?? example);
});

$("[data-paper-copy]").addEventListener("click", async () => {
  const copied = await copyTaskText(report.value);
  if (!copied) {
    report.focus();
    report.select();
  }
  $("[data-paper-copy-status]").textContent = copied ? "已复制，可以粘贴给老师或留作自己的复习记录。" : "小结已选中，可手动复制。";
});

window.addEventListener("storage", event => {
  if (event.key === reviewStorageKey || event.key === null) refreshSaved();
});
window.addEventListener("pageshow", refreshSaved);

book = readBook();
openPaper(findPaper(book, book.active) ?? example, false);
$("[data-paper-controls]").hidden = false;
$("[data-paper-workbench]").hidden = false;
