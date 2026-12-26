import {setFormulaText} from "./math-fragments.mjs?v=1";
import {nextStep, routeBank, routeStepKey, stepProgress} from "./route-state.mjs?v=1";

const root = document.querySelector("[data-routes]");
const catalog = root.querySelector("[data-route-catalog]");
const cards = new Map([...catalog.querySelectorAll("[data-route-card]")].map(card => [card.dataset.routeCard, card]));
const bank = routeBank(JSON.parse(root.querySelector("[data-route-bank]").textContent));
const notice = root.querySelector("[data-route-storage]");
const values = new Map();
let storageAvailable = true;
let active;

const routes = new Map([...root.querySelectorAll("[data-route-board]")].map(board => [board.id, {
  id: board.dataset.routeBoard,
  node: board,
  steps: [...board.querySelectorAll("[data-route-step]")].map(node => {
    const link = node.querySelector("[data-route-step-link]");
    return {
      id: node.dataset.routeStep,
      kind: node.dataset.kind,
      ref: node.dataset.ref,
      node,
      link,
      action: link.textContent,
      title: node.querySelector("[data-route-step-title]").textContent,
      mark: node.querySelector("[data-route-mark]"),
      status: node.querySelector("[data-route-step-state]")
    };
  })
}]));

function storageUnavailable() {
  storageAvailable = false;
  notice.hidden = false;
}

function read(key) {
  if (storageAvailable) {
    try {
      const value = localStorage.getItem(key);
      try { values.set(key, JSON.parse(value)); }
      catch { values.set(key, null); }
    } catch { storageUnavailable(); }
  }
  return values.get(key) ?? null;
}

function storeCheck(key, checked) {
  values.set(key, checked);
  if (!storageAvailable) return;
  try { localStorage.setItem(key, JSON.stringify(checked)); }
  catch { storageUnavailable(); }
}

function updateBoard(route, items, completed) {
  const board = route.node;
  for (const {step, progress} of items) {
    step.node.dataset.phase = progress.phase;
    step.link.textContent = progress.action ?? step.action;
    step.status.hidden = !progress.detail;
    step.status.textContent = progress.detail ?? "";
    if (step.mark) step.mark.checked = progress.phase === "done";
  }

  board.querySelector("[data-route-progress]").value = completed;
  board.querySelector("[data-route-progress-text]").textContent = "已完成 " + completed + " / " + items.length + " 步";

  const next = nextStep(items);
  const label = board.querySelector("[data-route-next-label]");
  const title = board.querySelector("[data-route-next-title]");
  const link = board.querySelector("[data-route-next-link]");
  board.querySelector("[data-route-notebook]").hidden = next.mode === "finish" && !board.dataset.routePapers;
  if (next.item) {
    const {step, progress} = next.item;
    label.textContent = {next: "推荐下一步", resume: "接着学", review: "补一补这部分"}[next.mode];
    title.textContent = step.title;
    link.href = step.link.href;
    link.textContent = progress.action ?? step.action;
  } else {
    label.textContent = "这一轮已完成";
    title.textContent = board.dataset.routePapers
      ? "挑一道官方题，检查能否独立应用。"
      : "打开错题本，按计划再做错过的题。";
    link.href = board.dataset.routePapers || root.dataset.reviewUrl;
    link.textContent = board.dataset.routePapers ? "找同课程真题" : "打开错题本";
  }
}

function refresh() {
  for (const route of routes.values()) {
    const items = route.steps.map(step => ({step, progress: stepProgress(route.id, step, bank, read)}));
    const completed = items.filter(item => item.progress.phase === "done").length;
    const started = items.some(item => item.progress.phase !== "ready");
    const card = cards.get(route.id);
    const progress = card.querySelector("[data-route-card-progress]");
    progress.textContent = started ? "已完成 " + completed + " / " + items.length + " 步" : progress.dataset.initial;
    const link = card.querySelector("[data-route-open]");
    const action = completed === items.length ? "查看路线" : started ? "继续路线" : "打开路线";
    link.textContent = action;
    link.setAttribute("aria-label", action + " " + card.querySelector("h3").textContent);
    if (route === active) updateBoard(route, items, completed);
  }
}

function navigate(moveFocus = false) {
  const hash = location.hash.slice(1);
  active = routes.get(hash);
  catalog.hidden = Boolean(active);
  for (const route of routes.values()) route.node.hidden = active !== route;
  root.querySelector("[data-route-invalid]").hidden = Boolean(active) || hash === "routes" || !hash;
  refresh();
  if (moveFocus) {
    const heading = active ? active.node.querySelector("[data-route-title]") : catalog.querySelector("h1");
    heading.focus({preventScroll: true});
    (active?.node ?? catalog).scrollIntoView({block: "start"});
  }
}

for (const card of cards.values()) {
  const progress = card.querySelector("[data-route-card-progress]");
  progress.dataset.initial = progress.textContent;
}
for (const route of routes.values()) {
  route.node.querySelector("[data-route-summary]").hidden = false;
  for (const step of route.steps) {
    if (!step.mark) continue;
    step.mark.closest("[data-route-mark-control]").hidden = false;
    step.mark.addEventListener("change", () => {
      storeCheck(routeStepKey(route.id, step.id), step.mark.checked);
      refresh();
    });
  }
}
for (const node of root.querySelectorAll("[data-route-math]")) setFormulaText(node, node.dataset.routeMath);
window.addEventListener("hashchange", () => navigate(true));
window.addEventListener("pageshow", refresh);
window.addEventListener("storage", refresh);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refresh();
});
navigate(Boolean(location.hash));
