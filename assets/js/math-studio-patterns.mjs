import {Graph, circle, color, control, fmt, legend, line, px, rect, result, stat, tag, text} from "./math-studio-core.mjs?v=school3";

const center = {"text-anchor": "middle"};
const strokeDash = {"stroke-dasharray": "6 5"};
const level = "初等数学";

function gcd(a, b) {
  while (b) [a, b] = [b, a % b];
  return a;
}

const multiplicationCircle = {
  id: "multiplication-circle",
  title: "乘法表画心形",
  shortcut: "乘法表画心形",
  category: "数与图形",
  level,
  symbolTex: "j\\mapsto kj\\bmod n",
  summary: "把乘法的余数画成弦，看看乘数变了以后，圆内会长出什么花纹。",
  question: "先猜一猜：把乘数从 2 改成 3，心形会变成什么？试试选一个与点数互质的乘数。",
  keywords: "乘法表 心形 模运算 余数 最大公因数 心脏线 times table modular arithmetic cardioid",
  animate: "progress",
  controls: [
    control("n", "圆周上的点数 n", 30, 180, 6, 120),
    control("k", "乘数 k", 1, 15, 1, 2),
    control("progress", "连线进度", 0, 100, 1, 100, {unit: "%"})
  ],
  presets: [
    {label: "画出心形", values: {k: 2}},
    {label: "乘以三", values: {k: 3}},
    {label: "另一种花纹", values: {k: 7}},
    {label: "从第一条线开始", values: {k: 2, progress: 0}}
  ],
  tex: p => "j\\longmapsto (" + p.k + "j)\\bmod " + p.n + ",\\qquad j=0,1,\\ldots," + (p.n - 1),
  render({n, k, progress}) {
    const point = j => {
      const angle = 2 * Math.PI * j / n - Math.PI / 2;
      return [380 + 180 * Math.cos(angle), 229 - 180 * Math.sin(angle)];
    };
    const destinations = Array.from({length: n}, (_, j) => (k * j) % n);
    const drawn = Math.floor(n * progress / 100);
    const endpointCount = n / gcd(n, k);
    let svg = circle(380, 229, 180, "green", {
      "fill-opacity": .035, stroke: color("muted"), "stroke-width": 1.5
    });
    const chords = destinations.slice(0, drawn).map((to, from) => {
      if (from === to) return "";
      const [x1, y1] = point(from);
      const [x2, y2] = point(to);
      return "M" + px(x1) + " " + px(y1) + "L" + px(x2) + " " + px(y2);
    }).join("");
    svg += tag("path", {d: chords, fill: "none", stroke: color("green"), "stroke-width": 1.15, "stroke-opacity": .4});
    for (let j = 0; j < n; j++) {
      svg += circle(...point(j), j % (n / 6) === 0 ? 2.8 : 1.3, "muted", {"fill-opacity": .63});
    }
    const from = drawn - 1;
    const to = destinations[from];
    if (from >= 0) {
      svg += line(...point(from), ...point(to), "gold", {"stroke-width": 3});
      svg += circle(...point(from), 5.5, "blue") + circle(...point(to), 5, "gold");
    }
    svg += text(380, 37, "从圆的底部起逆时针给点编号", {...center, "font-size": 17});
    svg += text(380, 448, drawn === 0 ? "拖动进度，开始连线" : "高亮的连线：" + from + " → " + to,
      {...center, "font-size": 19, fill: color("gold")});

    return result(svg, "", [
      stat("已处理的起点", drawn + " / " + n),
      stat("不同终点的总数", endpointCount),
      stat("高亮连线", drawn === 0 ? "尚未开始" : from + " → " + to)
    ], [
      "每条弦由一个起点出发。把编号乘以乘数后除以点数，余数就是终点的编号。",
      "乘以 2 时密集的弦围出心形轮廓。乘数和点数有公因数时，终点会集中在一部分编号上。"
    ], {destinations, endpointCount, drawn}, legend(["green", "乘法连线"], ["blue", "当前起点"], ["gold", "当前终点"]));
  }
};

function fold(distance, side) {
  const position = distance % (2 * side);
  return Math.min(position, 2 * side - position);
}

const mirrorBilliards = {
  id: "mirror-billiards",
  title: "台球反弹：第几次会撞上角？",
  shortcut: "台球反弹",
  category: "数与图形",
  level,
  symbolTex: "\\operatorname{lcm}(w,h)",
  summary: "从球桌一角沿 45° 方向出发，把每次反弹展开成一条直线。",
  question: "为什么把桌子的长、宽改成两个互质的整数，球通常要多反弹几次才会到角落？",
  keywords: "台球 反射 镜像 最小公倍数 整除 反弹 激光 billiards lcm reflection",
  animate: "progress",
  controls: [
    control("w", "球桌的宽 w", 2, 10, 1, 6),
    control("h", "球桌的高 h", 2, 8, 1, 4),
    control("progress", "轨迹进度", 0, 100, 1, 100, {unit: "%"})
  ],
  presets: [
    {label: "直接到对角", values: {w: 5, h: 5}},
    {label: "反弹几次", values: {w: 6, h: 4}},
    {label: "互质的边长", values: {w: 7, h: 5}},
    {label: "从角落发球", values: {w: 6, h: 4, progress: 0}}
  ],
  tex: p => "L=\\operatorname{lcm}(" + p.w + "," + p.h + "),\\qquad N=\\frac{L}{w}+\\frac{L}{h}-2",
  render({w, h, progress}) {
    const period = w * h / gcd(w, h);
    const elapsed = period * progress / 100;
    const hitTimes = [0, period];
    for (let t = w; t < period; t += w) hitTimes.push(t);
    for (let t = h; t < period; t += h) hitTimes.push(t);
    hitTimes.sort((a, b) => a - b);
    const position = t => [fold(t, w), fold(t, h)];
    const final = position(period);
    const bounces = hitTimes.length - 2;
    const table = new Graph({
      xmin: -.7, xmax: w + .7, ymin: -.8, ymax: h + .8, equal: true,
      area: {x: 28, y: 71, w: 372, h: 332}, id: "billiards-table", xticks: [], yticks: []
    });
    let folded = table.rectangle(0, 0, w, h, "green", {
      "fill-opacity": .08, stroke: color("green"), "stroke-width": 3.2
    });
    for (let i = 1; i < hitTimes.length; i++) {
      const a = hitTimes[i - 1];
      const b = hitTimes[i];
      folded += table.segment(...position(a), ...position(b), "blue", {"stroke-opacity": .21, ...strokeDash});
      if (elapsed > a) {
        folded += table.segment(...position(a), ...position(Math.min(b, elapsed)), "blue", {"stroke-width": 2.9});
      }
      if (i < hitTimes.length - 1 && elapsed >= b) folded += table.point(...position(b), 3.6, "blue");
    }
    folded += table.point(0, 0, 5, "green") + table.point(...final, 7, "pink");
    folded += table.point(...position(elapsed), 6, "gold");

    const x = 446, y = 98, size = 260;
    const unfoldedX = t => x + size * t / period;
    const unfoldedY = t => y + size - size * t / period;
    let unfolded = rect(x, y, size, size, "green", {"fill-opacity": .06, stroke: color("muted")});
    for (let t = w; t < period; t += w) unfolded += line(unfoldedX(t), y, unfoldedX(t), y + size, "muted", {"stroke-opacity": .45, "stroke-width": 1});
    for (let t = h; t < period; t += h) unfolded += line(x, unfoldedY(t), x + size, unfoldedY(t), "muted", {"stroke-opacity": .45, "stroke-width": 1});
    unfolded += line(x, y + size, x + size, y, "blue", {"stroke-opacity": .3, ...strokeDash});
    unfolded += line(x, y + size, unfoldedX(elapsed), unfoldedY(elapsed), "blue");
    unfolded += circle(x + size, y, 7, "pink") + circle(unfoldedX(elapsed), unfoldedY(elapsed), 5.5, "gold");
    unfolded += text(x + size, y - 16, "(" + period + ", " + period + ")", {"text-anchor": "end", "font-size": 17, fill: color("pink")});

    const svg = text(215, 42, "原桌上的反弹轨迹", {...center, "font-size": 19}) +
      text(576, 42, "展开后的直线路径", {...center, "font-size": 19}) +
      folded + unfolded + text(380, 446, "展开图的格点对应球桌的四个角", {...center, fill: color("muted"), "font-size": 17});
    return result(svg, "", [
      stat("首次撞角前反弹次数 N", bounces),
      stat("展开后横纵位移 L", period),
      stat("最终撞到的角", "(" + final.join(", ") + ")"),
      stat("已经发生的反弹", hitTimes.slice(1, -1).filter(t => t <= elapsed).length)
    ], [
      "理想球桌上，球沿 45° 出发，撞到一条边只翻转一个方向。展开每次反弹后，横、纵位移相等。",
      "首次同时撞两条边时，位移既是宽的倍数又是高的倍数。最终的角落不计作反弹。"
    ], {period, bounces, final, hitTimes, current: position(elapsed)}, legend(["blue", "路径"], ["gold", "当前球位置"], ["pink", "首次到达的角"]));
  }
};

function snowflakeStep(vertices) {
  const outline = [];
  const bumps = [];
  for (let i = 0; i < vertices.length; i++) {
    const [x, y] = vertices[i];
    const [endX, endY] = vertices[(i + 1) % vertices.length];
    const dx = (endX - x) / 3, dy = (endY - y) / 3;
    const first = [x + dx, y + dy];
    const last = [x + 2 * dx, y + 2 * dy];
    const tip = [first[0] + .5 * dx + Math.sqrt(3) / 2 * dy, first[1] + .5 * dy - Math.sqrt(3) / 2 * dx];
    outline.push([x, y], first, tip, last);
    bumps.push([first, tip, last]);
  }
  return {outline, bumps};
}

const kochSnowflake = {
  id: "koch-snowflake",
  title: "分形雪花：周长变大，面积呢？",
  shortcut: "分形雪花",
  category: "数列与级数",
  level,
  symbolTex: "\\left(\\frac43\\right)^n",
  summary: "每一轮都在边上长出小三角形，比较周长和面积的增长速度。",
  question: "每次都增加了面积，为什么雪花仍然能装进一个固定大小的圆里？",
  keywords: "科赫雪花 分形 面积 周长 等比数列 koch snowflake fractal perimeter",
  animate: "n",
  controls: [control("n", "迭代轮数 n", 0, 5, 1, 2)],
  presets: [
    {label: "起始三角形", values: {n: 0}},
    {label: "长出第一层尖角", values: {n: 1}},
    {label: "长出更多小尖角", values: {n: 5}}
  ],
  tex: () => "\\begin{aligned}\\frac{P_n}{P_0}&=\\left(\\frac43\\right)^n\\\\[4pt]\\frac{A_n}{A_0}&=\\frac85-\\frac35\\left(\\frac49\\right)^n\\end{aligned}",
  render({n}) {
    const baseHeight = Math.sqrt(3) / 2;
    const initial = [[-.5, -baseHeight / 3], [.5, -baseHeight / 3], [0, 2 * baseHeight / 3]];
    let outline = initial, bumps = [];
    for (let i = 0; i < n; i++) ({outline, bumps} = snowflakeStep(outline));
    const perimeterFactor = (4 / 3) ** n;
    const areaFactor = 8 / 5 - 3 / 5 * (4 / 9) ** n;
    const graph = new Graph({
      xmin: -.66, xmax: .66, ymin: -.66, ymax: .66, equal: true,
      area: {x: 27, y: 57, w: 416, h: 368}, id: "snowflake-plot", xticks: [], yticks: []
    });
    const shapes = bumps.map(triangle => triangle.map(([x, y], i) => (i ? "L" : "M") + px(graph.X(x)) + " " + px(graph.Y(y))).join("") + "Z").join("");
    let svg = graph.polygon(outline, "green", {"fill-opacity": .12, stroke: color("green"), "stroke-width": 1.8});
    if (n > 0) {
      svg += tag("path", {d: shapes, fill: color("gold"), "fill-opacity": .58});
      svg += graph.polygon(initial, "blue", {fill: "none", stroke: color("blue"), "stroke-width": 1.6, ...strokeDash});
    }

    const barX = 477;
    const barScale = 49;
    const bars = [
      {y: 150, factor: perimeterFactor, title: "周长相对起始值", name: "green"},
      {y: 270, factor: areaFactor, title: "面积相对起始值", name: "gold"}
    ];
    for (const bar of bars) {
      svg += text(barX, bar.y - 17, bar.title, {"font-size": 18});
      svg += rect(barX, bar.y, 214, 22, "grid", {rx: 5});
      svg += rect(barX, bar.y, bar.factor * barScale, 22, bar.name, {rx: 5});
      svg += line(barX + barScale, bar.y - 5, barX + barScale, bar.y + 28, "muted", {"stroke-width": 1.3});
      svg += text(barX, bar.y + 54, fmt(bar.factor, 4) + " 倍", {"font-size": 20, fill: color(bar.name)});
    }
    svg += text(barX, 386, "细线标出起始值", {fill: color("muted"), "font-size": 16});
    return result(svg, "", [
      stat("当前边数", outline.length),
      stat("周长与起始周长之比", fmt(perimeterFactor, 5)),
      stat("面积与起始面积之比", fmt(areaFactor, 5)),
      stat("面积相对起始值的上限", 1.6)
    ], [
      "每条边用四段同样长的小边替换，每小段是原边的三分之一，周长每轮乘以 4/3。",
      "每轮新添小三角形的总面积只有上轮的 4/9。面积递增并趋近原来的 8/5 倍，周长却没有上限。"
    ], {outline, sides: outline.length, perimeterFactor, areaFactor}, legend(["green", "当前雪花"], ["gold", "本轮新增面积"], ["blue", "起始三角形"]));
  }
};

export default [multiplicationCircle, mirrorBilliards, kochSnowflake];
