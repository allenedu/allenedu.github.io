import {plainToTex} from "./math-notation.mjs?v=school3";
import {setMath,setMixedMath,renderMath} from "./math-renderer.mjs?v=school3";
import {homeProgress} from "./home-progress.mjs?v=1";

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

const more = continuation.querySelector("[data-home-more]");
let refreshTimer;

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

function toggleExtra(expanded) {
  more.setAttribute("aria-expanded", String(expanded));
  more.textContent = expanded ? "收起" : "查看全部（" + progressList.children.length + "）";
  [...progressList.children].forEach((card, index) => { card.hidden = !expanded && index >= 3; });
}

function showProgress() {
  const {cards, refreshAt} = homeProgress(bank, key => localStorage.getItem(key));
  progressList.replaceChildren(...cards.map(({action, title, detail, dest, hash}) =>
    shortcut(action, title, detail, continuation.dataset[dest] + hash)));
  continuation.hidden = cards.length === 0;
  more.hidden = cards.length <= 3;
  toggleExtra(!more.hidden && more.getAttribute("aria-expanded") === "true");
  clearTimeout(refreshTimer);
  refreshTimer = window.setTimeout(showProgress, Math.max(100, refreshAt - Date.now() + 100));
}

more.addEventListener("click", () => toggleExtra(more.getAttribute("aria-expanded") !== "true"));
showProgress();
window.addEventListener("pageshow", event => { if (event.persisted) showProgress(); });
window.addEventListener("storage", event => { if (!event.key?.startsWith("allen-daily-")) showProgress(); });
document.addEventListener("visibilitychange", () => { if (!document.hidden) showProgress(); });
