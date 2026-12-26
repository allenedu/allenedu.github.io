import {plainToTex} from "./math-notation.mjs?v=school3";
import {setMath,setMixedMath,renderMath} from "./math-renderer.mjs?v=school3";
import {practiceProgressKey} from "./practice-state.mjs?v=2";
import {expireAttempt, quizStorageKey} from "./quiz-state.mjs?v=1";
import {dateKey, isDue, readReviews, reviewStorageKey} from "./study-state.mjs?v=2";

document.querySelectorAll("[data-math-lab]").forEach(function (lab) {
  var inputs = Array.from(lab.querySelectorAll("[data-parameter]"));
  var curve = lab.querySelector("[data-curve]");
  var vertex = lab.querySelector("[data-vertex]");
  var insight = lab.querySelector("[data-lab-insight]");
  var equation = lab.querySelector("[data-equation]");
  var description = lab.querySelector("#lab-graph-description");
  function number(value) { return String(Number(value.toFixed(2))); }
  function updateGraph() {
    var parameters = {};
    inputs.forEach(function (input) {
      parameters[input.dataset.parameter] = Number(input.value);
      setMixedMath(lab.querySelector('[data-output="' + input.dataset.parameter + '"]'),number(Number(input.value)),{numbers:true});
    });
    var a = parameters.a, h = parameters.h, k = parameters.k;
    /* The viewport is x in [-5, 5], y in [-4, 6]. SVG y increases downward. */
    var path = "";
    for (var i = 0; i <= 400; i++) {
      var x = -5 + i / 40;
      var y = a * Math.pow(x - h, 2) + k;
      path += (i === 0 ? "M" : "L") + number(300 + 50 * x) + " " + number(227 - 32 * y);
    }
    curve.setAttribute("d", path);
    vertex.setAttribute("cx", number(300 + 50 * h));
    vertex.setAttribute("cy", number(227 - 32 * k));
    vertex.style.display = a === 0 ? "none" : "";
    var term = h === 0 ? "x²" : "(x " + (h < 0 ? "+ " : "− ") + number(Math.abs(h)) + ")²";
    var coefficient = a === 1 ? "" : a === -1 ? "−" : number(a) + " ";
    var formula = a === 0 ? "y = " + number(k) : "y = " + coefficient + term + (k === 0 ? "" : " " + (k < 0 ? "− " : "+ ") + number(Math.abs(k)));
    setMath(equation,plainToTex(formula));
    var explanation = a === 0 ? "a = 0，函数退化为水平直线 y = " + number(k) + "。" : "开口" + (a > 0 ? "向上" : "向下") + "，顶点位于 (" + number(h) + ", " + number(k) + ")。";
    setMixedMath(insight,explanation);
    if (description) description.textContent = formula + "。" + explanation;
    renderMath(lab);
  }
  inputs.forEach(function (input) { input.addEventListener("input", updateGraph); });
  lab.querySelector("[data-reset-lab]").addEventListener("click", function () {
    inputs.forEach(function (input) { input.value = input.defaultValue; });
    updateGraph();
  });
  updateGraph();
});

const continuation = document.querySelector("[data-home-continue]");
const bank = JSON.parse(continuation.querySelector("[data-home-catalog]").textContent);
const progressList = continuation.querySelector("[data-home-progress]");

function read(key) {
  try { return JSON.parse(localStorage.getItem(key) || "null"); }
  catch { return null; }
}

function latestPractice() {
  return bank.practice.map(topic => {
    const responses = read(practiceProgressKey(topic.id));
    const times = topic.itemIds.map(id => responses?.[id]?.checkedAt).filter(Number.isSafeInteger);
    return {topic, answered: times.length, last: Math.max(0, ...times)};
  }).filter(({topic, answered}) => answered > 0 && answered < topic.itemIds.length)
    .sort((a, b) => b.last - a.last)[0];
}

function latestQuiz() {
  return bank.quiz.map(set => ({set, attempt: expireAttempt(read(quizStorageKey(set.id)))}))
    .filter(({attempt}) => Number.isSafeInteger(attempt?.startedAt) && attempt.submittedAt === null)
    .sort((a, b) => b.attempt.startedAt - a.attempt.startedAt)[0];
}

function dueCount() {
  try {
    const today = dateKey();
    return readReviews(read(reviewStorageKey) ?? []).filter(note => isDue(note, today)).length;
  } catch { return 0; }
}

function shortcut(action, title, detail, href) {
  const item = document.createElement("li");
  const link = document.createElement("a");
  link.href = href;
  const label = document.createElement("span");
  label.textContent = action;
  const heading = document.createElement("strong");
  heading.textContent = title;
  const status = document.createElement("small");
  status.textContent = detail;
  link.append(label, heading, status);
  item.append(link);
  return item;
}

function showProgress() {
  const cards = [];
  const practice = latestPractice();
  const quiz = latestQuiz();
  const due = dueCount();

  if (practice) {
    const {topic, answered} = practice;
    cards.push(shortcut("继续练习", topic.title, "已作答 " + answered + " / " + topic.itemIds.length + " 题",
      continuation.dataset.practiceUrl + "#" + topic.id));
  }
  if (quiz) {
    cards.push(shortcut("继续自测", quiz.set.title, quiz.attempt.deadline === null ? "不限时作答" : "限时作答中",
      continuation.dataset.quizUrl + "#take/" + quiz.set.id));
  }
  if (due) cards.push(shortcut("复做错题", "今日待复习", due + " 道题", continuation.dataset.reviewUrl));

  progressList.replaceChildren(...cards);
  continuation.hidden = cards.length === 0;
}

showProgress();
window.addEventListener("pageshow", showProgress);
window.addEventListener("storage", showProgress);
