import {setFormulaText} from "./math-fragments.mjs?v=1";

const page = document.querySelector("[data-exam-reading]");
const $ = selector => page.querySelector(selector);
const bank = JSON.parse($("[data-reading-bank]").textContent);
const exercises = new Map(bank.map(exercise => [exercise.id, exercise]));
const choices = $("[data-reading-choices-field]");
const form = $("[data-reading-form]");
const check = $("[data-reading-check]");
const picker = $("[data-reading-select]");
const title = $("[data-reading-title]");
const storageNotice = $("[data-reading-storage]");
const prefix = "allen-exam-reading-v1-";
const decisions = new Map();
let storageAvailable = true;
let current;

function element(tag, attrs = {}, text) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  if (text !== undefined) node.textContent = text;
  return node;
}

function storageFailed() {
  storageAvailable = false;
  storageNotice.hidden = false;
}

function restore() {
  if (!storageAvailable) return;
  try {
    for (const exercise of bank) {
      const saved = localStorage.getItem(prefix + exercise.id);
      if (exercise.options.some(choice => choice.id === saved)) decisions.set(exercise.id, saved);
      else decisions.delete(exercise.id);
    }
  } catch { storageFailed(); }
}

function save(exercise, choice) {
  decisions.set(exercise.id, choice);
  if (storageAvailable) {
    try { localStorage.setItem(prefix + exercise.id, choice); }
    catch { storageFailed(); }
  }
}

const missed = exercise => decisions.has(exercise.id) && decisions.get(exercise.id) !== exercise.correct;
const pending = exercise => !decisions.has(exercise.id);

function renderProgress() {
  const count = bank.filter(missed).length;
  $("[data-reading-count]").textContent = "已练 " + decisions.size + " / " + bank.length + " 题";
  $("[data-reading-progress]").value = decisions.size;
  $("[data-reading-missed]").textContent = count ? count + " 题待重做" : "";
  $("[data-reading-missed-action]").hidden = count === 0;
  for (const option of picker.options) {
    const exercise = exercises.get(option.value);
    const suffix = pending(exercise) ? "" : missed(exercise) ? " · 待重做" : " · 已答对";
    option.textContent = exercise.title + suffix;
  }
}

function renderPrompt(highlight = false) {
  const prompt = $("[data-reading-en]");
  setFormulaText(prompt, current.en);
  if (!highlight) return;
  for (const cue of current.cues) {
    for (const node of Array.from(prompt.childNodes)) {
      if (node.nodeType !== Node.TEXT_NODE) continue;
      const index = node.textContent.indexOf(cue);
      if (index < 0) continue;
      const text = node.textContent;
      node.replaceWith(document.createTextNode(text.slice(0, index)), element("mark", {}, cue),
        document.createTextNode(text.slice(index + cue.length)));
    }
  }
}

function renderChoices() {
  choices.disabled = false;
  check.disabled = true;
  check.hidden = false;
  $("[data-reading-options]").replaceChildren(...current.options.map((option, index) => {
    const label = element("label", {class: "reading-option"});
    const input = element("input", {type: "radio", name: "answer", value: option.id});
    const letter = element("span", {class: "reading-choice-letter", "aria-hidden": "true"}, "ABC"[index]);
    const answer = element("span", {lang: "en", class: "reading-choice-text"});
    setFormulaText(answer, option.text);
    label.append(input, letter, answer, element("small", {class: "reading-choice-result", hidden: ""}));
    return label;
  }));
}

function openExercise(exercise, focus = true) {
  current = exercise;
  for (const button of page.querySelectorAll("[data-reading-subject]")) {
    button.setAttribute("aria-pressed", String(button.dataset.readingSubject === exercise.subject));
  }
  const group = bank.filter(item => item.subject === exercise.subject);
  picker.replaceChildren(...group.map(item => element("option", {value: item.id}, item.title)));
  picker.value = exercise.id;
  title.textContent = exercise.title;
  $("[data-reading-course]").textContent = exercise.course;
  renderPrompt();
  setFormulaText($("[data-reading-zh]"), exercise.zh);
  $("[data-reading-translation]").open = false;
  $("[data-reading-cue]").hidden = true;
  $("[data-reading-feedback]").hidden = true;
  $("[data-reading-variant]").open = false;
  renderChoices();
  renderProgress();
  if (focus) title.focus();
}

function routeTo(exercise) {
  if (location.hash === "#" + exercise.id) openExercise(exercise);
  else location.hash = exercise.id;
}

function markChoices(selected) {
  for (const label of $("[data-reading-options]").children) {
    const value = label.querySelector("input").value;
    const correct = value === current.correct;
    const wrong = !correct && value === selected;
    if (!correct && !wrong) continue;
    label.dataset.result = correct ? "correct" : "missed";
    const status = label.querySelector(".reading-choice-result");
    status.textContent = correct ? "符合题意" : "你的选择";
    status.hidden = false;
  }
}

function showFeedback(option) {
  const passed = option.id === current.correct;
  const verdict = $("[data-reading-verdict]");
  verdict.textContent = passed ? "抓住了题目要求" : "这份作答还差一步";
  $("[data-reading-feedback]").dataset.result = passed ? "correct" : "missed";
  setFormulaText($("[data-reading-why]"), option.feedback);
  const reference = $("[data-reading-reference]");
  reference.hidden = passed;
  if (!passed) {
    const right = current.options.find(item => item.id === current.correct);
    setFormulaText(reference, right.feedback);
  }
  $("[data-reading-command]").textContent = current.command;
  setFormulaText($("[data-reading-target]"), current.target);
  $("[data-reading-cue]").hidden = false;
  renderPrompt(true);
  setFormulaText($("[data-reading-variant-en]"), current.variant.en);
  setFormulaText($("[data-reading-variant-answer]"), current.variant.answer);
  const next = bank[(bank.indexOf(current) + 1) % bank.length];
  const nextLink = $("[data-reading-next]");
  nextLink.href = "#" + next.id;
  nextLink.textContent = next === bank[0] ? "回到首题" : "下一题";
  const related = $("[data-reading-related]");
  related.hidden = !current.link;
  if (current.link) {
    related.href = new URL(current.link.url.slice(1), new URL(page.dataset.base, location.href)).href;
    related.textContent = current.link.label;
  }
  $("[data-reading-feedback]").hidden = false;
  verdict.focus();
}

for (const button of page.querySelectorAll("[data-reading-subject]")) {
  button.addEventListener("click", () => {
    const subject = button.dataset.readingSubject;
    if (subject === current.subject) return;
    const group = bank.filter(item => item.subject === subject);
    routeTo(group.find(pending) ?? group.find(missed) ?? group[0]);
  });
}
picker.addEventListener("change", () => routeTo(exercises.get(picker.value)));
$("[data-reading-missed-action]").addEventListener("click", () => {
  const exercise = bank.find(missed);
  if (exercise) routeTo(exercise);
});
$("[data-reading-retry]").addEventListener("click", () => {
  openExercise(current, false);
  choices.querySelector("input").focus();
});
form.addEventListener("change", () => { check.disabled = false; });
form.addEventListener("submit", event => {
  event.preventDefault();
  if (choices.disabled) return;
  const selected = new FormData(form).get("answer");
  const option = current.options.find(item => item.id === selected);
  if (!option) return;
  save(current, selected);
  markChoices(selected);
  choices.disabled = true;
  check.hidden = true;
  renderProgress();
  showFeedback(option);
});

function readRoute(focus) {
  openExercise(exercises.get(location.hash.slice(1)) ?? bank.find(pending) ?? bank.find(missed) ?? bank[0], focus);
}

window.addEventListener("hashchange", () => {
  if (!location.hash || exercises.has(location.hash.slice(1))) readRoute(true);
});
window.addEventListener("storage", event => {
  if (event.key === null || event.key.startsWith(prefix)) {
    restore();
    renderProgress();
  }
});
window.addEventListener("pageshow", () => {
  restore();
  renderProgress();
});

restore();
readRoute(false);
$("[data-reading-progress-card]").hidden = false;
$("[data-reading-workbench]").hidden = false;
