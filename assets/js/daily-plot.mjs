import {renderMath} from "./math-renderer.mjs?v=school3";

const NS = "http://www.w3.org/2000/svg";

export function drawDailyPlot(svg, graph, guide) {
  const g = graph;
  svg.replaceChildren();
  svg.setAttribute("aria-label", graph.alt);

  function add(tag, attrs) {
    const el = document.createElementNS(NS, tag);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
    svg.append(el);
    return el;
  }
  function label(x, y, value, color = "#e0f4f3", anchor = "middle") {
    const node = add("text", {x, y, fill:color, "text-anchor":anchor, "data-tex-svg":value});
    node.textContent = value;
  }
  const path = (d, style = "line") => add("path", {d, class:style});
  const dot = (cx, cy, r = 5) => add("circle", {cx, cy, r, class:"mark"});
  const gold = "#ffda87";
  function axes(x, y, xLabel, yLabel) {
    path(`M18 ${y}H382l-6 -3m6 3l-6 3 M${x} 145V12l-3 6m3 -6l3 6`, "axis");
    label(387, y - 10, xLabel, "#b7deda", "end");
    label(x + 10, 22, yLabel, "#b7deda", "start");
    label(x - 11, y + 19, 0);
  }

  if (g.kind === "axis") {
    const dir = g.up ? 1 : -1;
    const y = g.up ? 61 : 99;
    const x = 200 - 114 * g.h / g.d;
    axes(x, y, "x", "y");
    // Quadratic Bézier from t=-1.25 to 1.25 in y = 72(1-t²) with roots at ±1.
    const edge = y - dir * 40.5;
    path(`M57.5 ${edge} Q200 ${y + dir * 184.5} 342.5 ${edge}`);
    if (guide) {
      path("M200 13V147", "guide");
      path(`M86 ${y}H314`, "highlight");
      dot(200, y + dir * 72);
    }
    for (const side of [-1, 1]) {
      const px = 200 + side * 114;
      dot(px, y);
      label(px, y + (g.up ? -13 : 26), g.h + side * g.d, gold);
    }
  } else if (["slope", "motion", "resistance"].includes(g.kind)) {
    const isSlope = g.kind === "slope", isMotion = g.kind === "motion";
    const left = 58, right = 324, base = 129;
    const xa = left + (right - left) * g.x1 / g.x2;
    const sy = 94 / Math.max(g.y1, g.y2);
    const ya = base - g.y1 * sy, yb = base - g.y2 * sy;
    if (isMotion) path(`M${xa} ${base}V${ya}L${right} ${yb}V${base}Z`, guide ? "area focus" : "area");
    axes(left, base, isSlope ? "x" : isMotion ? "t/\\mathrm{s}" : "I/\\mathrm{A}",
      isSlope ? "y" : isMotion ? "v/(\\mathrm{m}\\,\\mathrm{s}^{-1})" : "U/\\mathrm{V}");
    if (isSlope) {
      path(`M${left} ${ya}H${xa}V${base}`, "dash");
      label(xa, 151, g.x1);
    }
    path(`M${left} ${yb}H${right}V${base}`, "dash");
    if (guide) {
      if (isMotion) path(`M${left} ${Math.max(ya, yb)}H${right}`, "guide");
      else path(`M${xa} ${ya}H${right}V${yb}`, "guide");
    }
    path(`M${xa} ${ya}L${right} ${yb}`);
    if (g.y1) {
      dot(xa, ya);
      label(left - 13, ya + 5, g.y1, gold, "end");
    }
    dot(right, yb);
    label(right, 151, g.x2, gold);
    label(left - 13, yb + 5, g.y2, gold, "end");
  } else if (g.kind === "wave") {
    axes(34, 89, "x/\\mathrm{m}", "y");
    let d = "";
    for (let i = 0; i <= 180; i++) {
      const py = 89 + 51 * Math.cos(i * Math.PI / 45);
      d += (i ? "L" : "M") + (34 + i * 1.8).toFixed(1) + " " + py.toFixed(2);
    }
    path(d);
    for (const i of [1, 3]) {
      const x = 34 + i * 81;
      path(`M${x} 38V89`, "dash");
      dot(x, 38);
      label(x, 111, g.wavelength * i / 2, gold);
    }
    if (guide) {
      path("M115 38H277", "guide");
      label(196, 26, "\\lambda", gold);
    }
  } else if (g.kind === "triangle") {
    const w = Math.min(275, 118 * g.b / g.a);
    const l = 200 - w / 2, r = 200 + w / 2, t = 132 - w * g.a / g.b;
    path(`M${l} 132V${t}L${r} 132Z`, "area");
    path(`M${l} ${t}V132H${r}`);
    path(`M${l} 118h14v14`, "axis");
    path(`M${l} ${t}L${r} 132`, "highlight");
    label(l - 21, (t + 132) / 2 + 6, g.a);
    label(200, 154, g.b);
    label(219, (t + 132) / 2 - 9, guide ? "c" : "?", gold);
  } else if (g.kind === "bars") {
    const scale = 97 / Math.max(...g.data);
    path("M24 128H376", "axis");
    g.data.forEach((value, i) => {
      const x = 64 + 68 * i;
      const h = value * scale;
      add("rect", {x:x-19, y:128-h, width:38, height:h, rx:4, class:"bar"});
      label(x, 118 - h, value, gold);
      label(x, 151, i + 1);
    });
    if (guide) {
      const y = 128 - scale * (g.data.reduce((a,b) => a + b) / g.data.length);
      path(`M24 ${y}H376`, "guide");
    }
  } else if (g.kind === "dots") {
    path("M27 113H373", "axis");
    const min = g.data[0], max = g.data.at(-1);
    const x = value => 47 + 306 * (value - min) / (max - min);
    for (let i = min; i <= max; i++) {
      path(`M${x(i)} 113v5`, "axis");
      label(x(i), 142, i);
    }
    g.data.forEach((value, i) => {
      const y = 90 - (i - g.data.indexOf(value)) * 31;
      if (guide && i === 3) dot(x(value), y, 12);
      else add("circle", {cx:x(value), cy:y, r:11, class:"bar"});
    });
  } else if (g.kind === "chance") {
    for (let i = 0; i < 20; i++) {
      const x = 80 + (i % 5) * 60, y = 24 + Math.floor(i / 5) * 37;
      const star = (guide ? i : (i * 7 + 3) % 20) < g.hits;
      add("circle", {cx:x, cy:y, r:15, class:star ? "mark" : "ball"});
      if (star) path(`M${x} ${y - 9}l2.7 6 6.3 1 -4.6 4.5 1.2 6.4 -5.6 -3 -5.6 3 1.2 -6.4 -4.6 -4.5 6.3 -1Z`, "star");
    }
  }
  renderMath(svg);
}
