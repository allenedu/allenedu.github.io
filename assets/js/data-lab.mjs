import {setFormulaText} from "./math-fragments.mjs?v=1";
import {drawLabPlot} from "./data-lab-plot.mjs?v=1";
import {fitLine, labKey, labNumber, labPoints, labRowLimit, labSheet, pastePairs, processedCSV} from "./data-lab-state.mjs?v=1";

const root = document.querySelector("[data-lab]");
const $ = selector => root.querySelector(selector);
const bank = new Map(JSON.parse($("[data-lab-data]").textContent).map(set => [set.id, set]));
const sheets = new Map();
const canvas = $("[data-lab-canvas]");
const rowsBody = $("[data-lab-rows]");
const transform = $("[data-lab-transform]");
const add = $("[data-lab-add]");
const residual = $('[data-lab-mode="residual"]');
let current, sheet, points, fit;
let plotMode = "fit";
let highlighted = -1;

function element(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

function texNumber(value) {
  const [base, exponent] = labNumber(value).split("e");
  return exponent === undefined ? base : base + "\\times10^{" + Number(exponent) + "}";
}

function getSheet(preset) {
  if (!sheets.has(preset.id)) {
    let saved;
    try { saved = JSON.parse(localStorage.getItem(labKey(preset.id)) || "null"); }
    catch { $("[data-lab-storage]").textContent = "浏览器保存暂时不可用，当前页面仍可作图。"; }
    sheets.set(preset.id, labSheet(preset, saved));
  }
  return sheets.get(preset.id);
}

function save(id, value) {
  try {
    localStorage.setItem(labKey(id), JSON.stringify(value));
    $("[data-lab-storage]").textContent = "数据保存在当前浏览器。";
  } catch { $("[data-lab-storage]").textContent = "当前页面仍可作图，浏览器暂时无法保存数据。"; }
}

function paint() {
  drawLabPlot(canvas, points, fit, plotMode, highlighted);
}

function makeRow(row, index) {
  const item = element("tr");
  item.dataset.rowIndex = index;
  const identifier = element("th", String(index + 1));
  identifier.scope = "row";
  identifier.className = "data-lab-row-number";
  item.append(identifier);
  for (const axis of ["x", "y"]) {
    const cell = element("td");
    const input = element("input");
    input.type = "text";
    input.inputMode = "decimal";
    input.maxLength = 64;
    input.value = row[axis];
    input.setAttribute("aria-label", "第 " + (index + 1) + " 组 " + current[axis]);
    input.dataset.axis = axis;
    input.addEventListener("input", () => {
      row[axis] = input.value;
      save(current.id, sheet);
      update();
    });
    cell.append(input);
    item.append(cell);
  }
  const choice = element("input");
  choice.type = "checkbox";
  choice.checked = row.use;
  choice.setAttribute("aria-label", "将第 " + (index + 1) + " 组计入拟合");
  choice.addEventListener("change", () => {
    row.use = choice.checked;
    save(current.id, sheet);
    update();
  });
  const flag = element("td");
  flag.className = "data-lab-use";
  flag.append(choice);
  item.append(flag);

  const remove = element("button", "×");
  remove.type = "button";
  remove.className = "data-lab-remove";
  remove.setAttribute("aria-label", "删除第 " + (index + 1) + " 组");
  remove.addEventListener("click", () => {
    sheet.rows.splice(index, 1);
    save(current.id, sheet);
    renderRows();
    update();
    const next = rowsBody.children[Math.min(index, sheet.rows.length - 1)];
    (next?.querySelector("input") ?? add).focus();
  });
  const action = element("td");
  action.append(remove);
  item.append(action);
  return item;
}

function renderRows() {
  rowsBody.replaceChildren(...sheet.rows.map(makeRow));
  const full = sheet.rows.length >= labRowLimit;
  add.disabled = full;
  add.title = full ? "已达到 " + labRowLimit + " 组上限" : "";
}

function updateMetrics() {
  const {slope, intercept, r} = fit;
  for (const [selector, value] of [
    ["[data-lab-slope]", slope], ["[data-lab-intercept]", intercept],
    ["[data-lab-correlation]", r], ["[data-lab-r2]", r == null ? null : r ** 2]
  ]) {
    $(selector).textContent = labNumber(value);
  }
  const squared = sheet.transform === "square";
  const yExpression = current.y_tex + (squared ? "^2" : "");
  const equation = $("[data-lab-equation]");
  const insight = $("[data-lab-insight]");
  insight.hidden = true;
  if (!fit.predict) {
    equation.textContent = "拟合方程";
    return;
  }

  setFormulaText(equation, "$\\widehat{" + yExpression + "}=" + texNumber(slope) + current.x_tex
    + (intercept < 0 ? "-" : "+") + texNumber(Math.abs(intercept)) + "$");
  if (current.id === "resistance" && !squared && slope > 0) {
    setFormulaText(insight, "利用斜率估计 $R\\approx" + texNumber(slope) + "\\,\\Omega$。");
    insight.hidden = false;
  }
  const g = 4 * Math.PI ** 2 / slope;
  if (current.id === "pendulum" && squared && slope > 0 && Number.isFinite(g)
    && points.filter(point => point.use).every(point => point.x > 0 && point.rawY > 0)) {
    setFormulaText(insight, "由平方图斜率估计 $g\\approx" + texNumber(g) + "\\,\\mathrm{m\\,s^{-2}}$。");
    insight.hidden = false;
  }
}

function update() {
  const result = labPoints(sheet.rows, sheet.transform);
  points = result.points;
  fit = fitLine(points);
  const bad = new Set(result.invalid);
  for (const [index, row] of Array.from(rowsBody.children).entries()) {
    row.toggleAttribute("data-lab-row-invalid", bad.has(index + 1));
    for (const input of row.querySelectorAll("input[data-axis]")) input.setAttribute("aria-invalid", String(bad.has(index + 1)));
  }
  $("[data-lab-data-status]").textContent = bad.size
    ? "检查第 " + [...bad].slice(0, 5).join("、") + " 组" + (bad.size > 5 ? "等 " + bad.size + " 组" : "") + "读数，填写两个有效数值。"
    : points.length ? "有效数据 " + points.length + " 组，计入拟合 " + fit.n + " 组。" : "先添加一组测量值，或展开下方粘贴数据。";
  $("[data-lab-export]").disabled = !points.length || bad.size > 0;
  residual.disabled = !fit.predict;
  if (!fit.predict) plotMode = "fit";
  for (const button of root.querySelectorAll("[data-lab-mode]")) {
    button.setAttribute("aria-pressed", String(button.dataset.labMode === plotMode));
  }

  const power = sheet.transform === "square" ? "^2" : "";
  const yExpression = current.y_tex + power;
  const xUnit = current.x_unit ? " $(" + current.x_unit + ")$" : "";
  const yUnit = current.y_unit ? " $(" + current.y_unit + power + ")$" : "";
  setFormulaText($("[data-lab-x-axis]"), "横轴 $" + current.x_tex + "$" + xUnit);
  const yAxis = plotMode === "residual" ? yExpression + "-\\widehat{" + yExpression + "}" : yExpression;
  setFormulaText($("[data-lab-y-axis]"), "纵轴 $" + yAxis + "$" + yUnit);
  canvas.setAttribute("aria-label", plotMode === "residual" ? "残差图，纵轴为观测值减拟合值" : "散点图，显示数据与拟合直线");
  canvas.hidden = !points.length;
  $("[data-lab-no-plot]").hidden = points.length > 0;
  $("[data-lab-legend]").hidden = !points.length;
  $("[data-lab-excluded]").hidden = !points.some(point => !point.use);
  $("[data-lab-line-key]").hidden = !fit.predict;
  $("[data-lab-fit-legend]").textContent = plotMode === "residual" ? "零残差参考线" : "拟合直线";

  $("[data-lab-fitting-status]").textContent = fit.error ?? (plotMode === "residual"
    ? "检查残差是否在零附近散开。明显弯曲的形状提示直线可能不适合。"
    : fit.n === 2 ? "两点确定一条直线。加入更多数据再检验拟合。"
    : fit.r === null ? "纵坐标不变时，斜率为零，相关系数与决定系数无定义。"
    : "拟合直线画在参与拟合的数据范围内。");
  updateMetrics();
  paint();
}

function show(focus = false) {
  current = bank.get(location.hash.slice(1)) ?? bank.values().next().value;
  sheet = getSheet(current);
  plotMode = "fit";
  highlighted = -1;
  for (const link of root.querySelectorAll("[data-lab-example]")) {
    if (link.dataset.labExample === current.id) link.setAttribute("aria-current", "true");
    else link.removeAttribute("aria-current");
  }
  $("[data-lab-title]").textContent = current.title;
  setFormulaText($("[data-lab-goal]"), current.goal);
  const check = $("[data-lab-check]");
  check.hidden = !current.check;
  check.open = false;
  check.querySelector("details").open = false;
  setFormulaText($("[data-lab-check-prompt]"), current.check ?? "");
  setFormulaText($("[data-lab-check-answer]"), current.answer ?? "");
  const related = $("[data-lab-related]");
  related.hidden = !current.related;
  if (current.related) {
    related.textContent = current.related.label;
    related.href = new URL(current.related.url.slice(1), new URL(root.dataset.base, location.href)).href;
  }
  $("[data-lab-x-header]").textContent = current.x;
  $("[data-lab-y-header]").textContent = current.y;
  transform.value = sheet.transform;
  $("[data-lab-reset]").hidden = !current.points.length;
  renderRows();
  update();
  if (focus) $("[data-lab-title]").focus();
}

add.addEventListener("click", () => {
  if (sheet.rows.length >= labRowLimit) return;
  sheet.rows.push({x: "", y: "", use: true});
  save(current.id, sheet);
  renderRows();
  update();
  rowsBody.lastElementChild.querySelector("input").focus();
});
transform.addEventListener("change", () => {
  sheet.transform = transform.value;
  save(current.id, sheet);
  update();
});
for (const button of root.querySelectorAll("[data-lab-mode]")) {
  button.addEventListener("click", () => {
    plotMode = button.dataset.labMode;
    update();
  });
}
rowsBody.addEventListener("focusin", event => {
  highlighted = Number(event.target.closest("tr").dataset.rowIndex);
  paint();
});
rowsBody.addEventListener("focusout", event => {
  if (!rowsBody.contains(event.relatedTarget)) {
    highlighted = -1;
    paint();
  }
});

$("[data-lab-import]").addEventListener("click", () => {
  const input = $("#data-lab-paste");
  const status = $("[data-lab-import-status]");
  const result = pastePairs(input.value);
  if (result.error) {
    status.textContent = result.error;
    return;
  }
  const custom = getSheet(bank.get("custom"));
  if (custom.rows.some(row => row.x.trim() || row.y.trim()) && !window.confirm("替换已保存的自定义表格？")) return;
  custom.rows = result.rows;
  save("custom", custom);
  input.value = "";
  status.textContent = "已将 " + result.rows.length + " 组数据导入自定义表格。";
  if (location.hash === "#custom") show();
  else location.hash = "custom";
});
$("[data-lab-reset]").addEventListener("click", () => {
  if (!window.confirm("恢复本示例的初始读数和纵轴变换？")) return;
  const initial = labSheet(current, null);
  sheets.set(current.id, initial);
  save(current.id, initial);
  show();
});
$("[data-lab-export]").addEventListener("click", () => {
  const blob = new Blob([processedCSV(points, fit)], {type: "text/csv;charset=utf-8"});
  const href = URL.createObjectURL(blob);
  const link = element("a");
  link.href = href;
  link.download = "Allen-data-" + current.id + ".csv";
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 5000);
});

$("[data-lab-workbench]").hidden = false;
show();
window.addEventListener("hashchange", () => show(true));
new ResizeObserver(paint).observe(canvas);
new MutationObserver(paint).observe(document.documentElement, {attributes: true, attributeFilter: ["data-theme"]});
