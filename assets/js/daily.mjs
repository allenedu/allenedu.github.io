import {dailyQuestion} from "./daily-questions.mjs?v=1";
import {drawDailyPlot} from "./daily-plot.mjs?v=1";
import {setFormulaText} from "./math-fragments.mjs?v=1";
import {dateKey} from "./study-state.mjs?v=2";

const board = document.querySelector("[data-daily]");
const find = selector => board.querySelector(selector);
const subjects = [...board.querySelectorAll("[data-subject]")];
const choices = [...board.querySelectorAll(".daily-choices button")];
const help = find("[data-daily-help]");
const message = find(".daily-message");
const follow = find("[data-daily-link]");
const today = find("[data-daily-today]");
const prompt = find("#daily-prompt");
const plot = find(".daily-plot");
const rounds = 12;
let day = dateKey();
let subject = "math";
let question;
let memory = new Map();

const key = () => "allen-daily-v1-" + subject;

function restore() {
  if (memory.has(subject)) return memory.get(subject);
  let saved;
  try { saved = JSON.parse(localStorage.getItem(key())); } catch { /* In-memory play still works. */ }
  if (saved?.day !== day) saved = null;
  const state = {
    day,
    round: Number.isInteger(saved?.round) && saved.round >= 0 && saved.round < rounds ? saved.round : 0,
    attempts: Array.from({length: rounds}, (_, i) => {
      const attempt = saved?.attempts?.[i];
      return {
        choice: [0,1,2].includes(attempt?.choice) ? attempt.choice : null,
        hint: attempt?.hint === true,
        solution: attempt?.solution === true
      };
    })
  };
  memory.set(subject, state);
  return state;
}

function save() {
  try { localStorage.setItem(key(), JSON.stringify(restore())); }
  catch { /* Keep the current visit usable with site storage disabled. */ }
}

function renderAnswer() {
  const state = restore();
  const attempt = state.attempts[state.round];
  const picked = attempt.choice;
  const correct = picked === question.correct;
  const finished = correct || attempt.solution;
  drawDailyPlot(plot, question.graph, finished || attempt.hint || picked !== null);
  for (const [i, button] of choices.entries()) {
    const mark = finished && i === question.correct ? "right" : i === picked ? "wrong" : "";
    button.dataset.mark = mark;
    button.firstElementChild.textContent = mark ? (mark === "right" ? "✓" : "×") : "ABC"[i];
    button.setAttribute("aria-pressed", String(i === picked));
    button.setAttribute("aria-disabled", String(finished));
  }
  help.hidden = finished;
  help.textContent = picked !== null || attempt.hint ? "看解析" : "看提示";
  follow.hidden = !finished;
  today.hidden = state.round === 0;
  message.replaceChildren();
  if (finished) {
    const label = correct ? "答对了！" : "答案选 " + "ABC"[question.correct] + "。";
    setFormulaText(message, label + question.solution);
  } else if (picked !== null) {
    setFormulaText(message, question.choices[picked].feedback + "再选一次试试。");
  } else if (attempt.hint) {
    setFormulaText(message, question.hint);
  }
}

function display() {
  const state = restore();
  question = dailyQuestion(subject, day, state.round);
  for (const button of subjects) button.setAttribute("aria-pressed", String(button.dataset.subject === subject));
  setFormulaText(prompt, question.prompt);
  for (const [i, button] of choices.entries()) setFormulaText(button.lastElementChild, question.choices[i].label);
  follow.href = board.dataset.base + question.link[0];
  follow.textContent = question.link[1] + " →";
  renderAnswer();
}

function changeRound(number) {
  restore().round = number;
  save();
  display();
  prompt.focus({preventScroll:true});
}

for (const button of subjects) {
  button.addEventListener("click", () => {
    subject = button.dataset.subject;
    display();
  });
}
for (const [index, button] of choices.entries()) {
  button.addEventListener("click", () => {
    if (button.getAttribute("aria-disabled") === "true") return;
    const state = restore();
    state.attempts[state.round].choice = index;
    save();
    renderAnswer();
  });
}
help.addEventListener("click", () => {
  const state = restore();
  const attempt = state.attempts[state.round];
  if (attempt.choice !== null || attempt.hint) attempt.solution = true;
  else attempt.hint = true;
  save();
  renderAnswer();
  if (attempt.solution) follow.focus({preventScroll:true});
});
find("[data-daily-next]").addEventListener("click", () => changeRound((restore().round + 1) % rounds));
today.addEventListener("click", () => changeRound(0));

function refreshDay() {
  if (day === dateKey()) return;
  day = dateKey();
  memory.clear();
  display();
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshDay(); });
window.addEventListener("pageshow", refreshDay);
window.addEventListener("storage", event => {
  for (const item of subjects) {
    const name = item.dataset.subject;
    if (!event.key || event.key === "allen-daily-v1-" + name) memory.delete(name);
  }
  if (!memory.has(subject)) display();
});
window.setInterval(refreshDay, 60000);
display();
document.querySelector("[data-daily-fallback]").hidden = true;
board.hidden = false;
