import {Graph, color, control, degrees, fmt, legend, poly, rect, result, stat, text} from "./math-studio-core.mjs?v=school3";

const center = {"text-anchor": "middle"};
const goalWidth = 6;
const level = "初等数学";

function shotAngle(distance, offset) {
  return Math.atan2(goalWidth * distance, distance ** 2 + offset * (offset + goalWidth));
}

const footballAngle = {
  id: "football-angle",
  title: "足球射门角：离门近就更好？",
  shortcut: "足球射门角",
  category: "几何与三角",
  level,
  symbolTex: "\\angle APB",
  summary: "沿一条跑动路线接近球门，找出球门张得最开的位置。",
  question: "踢球人从远处跑来，什么时候射门角最大？继续向底线靠近时，角度会发生什么变化？",
  keywords: "足球 射门角 球门 三角函数 最优化 最大角 football soccer angle optimization",
  animate: "x",
  controls: [
    control("x", "离底线的距离 x", 0, 18, .25, 11, {unit: " 米"}),
    control("b", "跑动路线在门柱外的偏距 b", .5, 6, .5, 2, {unit: " 米"})
  ],
  presets: [
    {label: "沿线起跑", values: {x: 18, b: 2}},
    {label: "贴近底线", values: {x: .5, b: 2}},
    {label: "接近最大视角", values: {x: 4, b: 2}},
    {label: "更偏的路线", values: {x: 8.5, b: 6}}
  ],
  tex: () => "\\begin{aligned}\\tan\\theta&=\\frac{6x}{x^2+b(b+6)}\\\\[3pt] x_{\\max}&=\\sqrt{b(b+6)}\\end{aligned}",
  render({x, b}) {
    const offsetY = goalWidth + b;
    const optimalX = Math.sqrt(b * offsetY);
    const angle = degrees(shotAngle(x, b));
    const maxAngle = degrees(shotAngle(optimalX, b));
    const field = new Graph({
      xmin: -1, xmax: 19, ymin: -1, ymax: 13.3, equal: true,
      area: {x: 23, y: 82, w: 393, h: 314}, id: "football-field", xticks: [], yticks: []
    });
    const start = Math.atan2(-offsetY, -x);
    const end = start - shotAngle(x, b);
    const fan = [[x, offsetY]];
    for (let j = 0; j <= 28; j++) {
      const ray = start + (end - start) * j / 28;
      fan.push([x + 1.6 * Math.cos(ray), offsetY + 1.6 * Math.sin(ray)]);
    }
    let pitch = field.rectangle(0, -.4, 18.5, 13, "green", {"fill-opacity": .075, stroke: color("grid")});
    pitch += field.segment(0, -.4, 0, 13, "muted", {"stroke-width": 2});
    pitch += field.segment(0, 0, 0, goalWidth, "green", {"stroke-width": 6, "stroke-linecap": "round"});
    pitch += field.segment(0, offsetY, 18.5, offsetY, "muted", {"stroke-dasharray": "6 5", "stroke-opacity": .6});
    pitch += field.polygon(fan, "blue", {"fill-opacity": .3});
    pitch += field.segment(x, offsetY, 0, 0, "blue") + field.segment(x, offsetY, 0, goalWidth, "blue");
    pitch += field.point(0, 0) + field.point(0, goalWidth);
    pitch += field.label(-.45, -.14, "A", {"text-anchor": "end", fill: color("green")});
    pitch += field.label(-.45, goalWidth, "B", {"text-anchor": "end", fill: color("green")});
    pitch += field.point(optimalX, offsetY, 8.5, "surface", {stroke: color("gold"), "stroke-width": 2.5});
    pitch += field.point(x, offsetY, 6, "blue") + field.label(x, offsetY + .75, "P", {...center, fill: color("blue")});

    const graph = new Graph({
      xmin: 0, xmax: 18, ymin: 0, ymax: 65,
      area: {x: 475, y: 103, w: 242, h: 250}, id: "football-angle-curve",
      xticks: [[0, "0"], [6, "6"], [12, "12"], [18, "18"]],
      yticks: [[0, "0°"], [20, "20°"], [40, "40°"], [60, "60°"]]
    });
    const angleCurve = graph.curve(d => degrees(shotAngle(d, b)), "blue", {samples: 140}) +
      graph.segment(optimalX, 0, optimalX, maxAngle, "gold", {"stroke-dasharray": "6 5"}) +
      graph.point(optimalX, maxAngle, 7, "gold") + graph.point(x, angle, 5.3, "blue");

    const svg = text(211, 46, "球场俯视", {...center, "font-size": 19}) + pitch +
      text(589, 46, "射门角 θ 随距离变化", {...center, "font-size": 19}) + graph.render(angleCurve) +
      text(587, 402, "离底线的距离 x（米）", {...center, "font-size": 17, fill: color("muted")}) +
      text(211, 433, "门柱之间宽 6 米", {...center, fill: color("muted"), "font-size": 17});
    return result(svg, "", [
      stat("当前位置的射门角", fmt(angle, 2) + "°"),
      stat("这条跑动路线的最大角", fmt(maxAngle, 2) + "°"),
      stat("最大角对应的距离", fmt(optimalX, 3) + " 米")
    ], [
      "蓝色的两条线指向门柱，夹角越大，球门在这个位置看起来越开阔。金色点标出这条跑动路线上的最大视角。",
      "沿门柱外侧的跑动路线靠近底线时，两根门柱最后看成同一个方向。跑道与门柱的偏距不同，最大视角的位置也不同。",
      "当距离为正时，正切式的分子和分母同时除以距离。分母变成两个乘积固定的正数之和，两项相等时和最小，角度最大。"
    ], {angle, maxAngle, optimalX}, legend(["blue", "当前点与射门角"], ["green", "球门"], ["gold", "最大视角"]));
  }
};

function blockViews(centerHeight) {
  const heights = [[2, 1, 0], [1, centerHeight, 3], [0, 3, 2]];
  const top = heights.map(row => row.map(value => value > 0));
  const front = heights[0].map((_, col) => Math.max(...heights.map(row => row[col])));
  const side = heights.map(row => Math.max(...row));
  return {heights, top, front, side, count: heights.flat().reduce((sum, value) => sum + value, 0)};
}

function isometricBlocks(heights) {
  const project = (x, y, z) => [217 + 45 * (x - y), 370 - 24 * (x + y) - 44 * z];
  const layout = [];
  let svg = "";
  for (const [y, row] of heights.entries()) {
    for (const [x, height] of row.entries()) {
      const face = [project(x, y, 0), project(x + 1, y, 0), project(x + 1, y + 1, 0), project(x, y + 1, 0)];
      svg += poly(face, "grid", {"fill-opacity": .66, stroke: color("muted"), "stroke-opacity": .23, "stroke-width": 1});
      layout.push({x, y, height});
    }
  }
  layout.sort((a, b) => b.x + b.y - a.x - a.y);
  for (const {x, y, height} of layout) {
    const name = x === 1 && y === 1 ? "pink" : "green";
    for (let z = 0; z < height; z++) {
      const bottom = project(x, y, z), top = project(x, y, z + 1);
      const faces = [
        {points: [project(x + 1, y, z), bottom, top, project(x + 1, y, z + 1)], opacity: .76},
        {points: [project(x, y + 1, z), bottom, top, project(x, y + 1, z + 1)], opacity: .54},
        {points: [top, project(x + 1, y, z + 1), project(x + 1, y + 1, z + 1), project(x, y + 1, z + 1)], opacity: .3}
      ];
      for (const face of faces) {
        svg += poly(face.points, "surface");
        svg += poly(face.points, name, {
          "fill-opacity": face.opacity, stroke: color(name), "stroke-width": 1.55, "stroke-linejoin": "round"
        });
      }
    }
  }
  return svg;
}

function profileGrid(x, y, heights) {
  const size = 29;
  let svg = "";
  for (const [column, height] of heights.entries()) {
    for (let z = 0; z < 4; z++) {
      svg += rect(x + size * column, y + size * (3 - z), size - 3, size - 3, z < height ? "blue" : "grid",
        {rx: 2, "fill-opacity": z < height ? .84 : .8});
    }
  }
  return svg;
}

const threeViews = {
  id: "cube-three-views",
  title: "积木三视图：看起来一样，块数一样吗？",
  shortcut: "积木三视图",
  category: "几何与三角",
  level,
  symbolTex: "N=\\sum_{i,j}h_{ij}",
  summary: "改变中间那列积木，检查主视图、左视图和俯视图是否一起改变。",
  question: "三张图都没变，能不能再藏一块积木？在哪个高度，正面和侧面终于看得出变化？",
  keywords: "立体几何 投影 三视图 积木 主视图 左视图 俯视图 isometric cubes orthographic views",
  animate: "h",
  controls: [control("h", "中间一列积木的高度 h", 0, 4, 1, 1)],
  presets: [
    {label: "中间空着", values: {h: 0}},
    {label: "中间一块", values: {h: 1}},
    {label: "藏到三块", values: {h: 3}},
    {label: "比旁边都高", values: {h: 4}}
  ],
  tex: () => "\\begin{aligned}N&=\\sum_{i,j}h_{ij}\\\\[3pt]F_i&=\\max_j h_{ij},\\quad L_j=\\max_i h_{ij}\\end{aligned}",
  render({h}) {
    const views = blockViews(h);
    let svg = text(215, 43, "立体积木模型", {...center, "font-size": 19}) +
      isometricBlocks(views.heights) +
      text(215, 421, "中间一列有 " + h + " 块", {...center, "font-size": 18, fill: color("pink")});
    svg += text(571, 43, "俯视图", {...center, "font-size": 19});
    for (const [row, values] of views.top.entries()) {
      for (const [col, present] of values.entries()) {
        const adjusted = row === 1 && col === 1;
        svg += rect(528 + 29 * col, 62 + 29 * (2 - row), 26, 26, present ? "blue" : "grid", {
          rx: 2, ...(adjusted ? {stroke: color("pink"), "stroke-width": 2.4} : {})
        });
      }
    }
    svg += text(489, 217, "主视图", {...center, "font-size": 19}) + profileGrid(446, 238, views.front);
    svg += text(650, 217, "左视图", {...center, "font-size": 19}) + profileGrid(607, 238, [...views.side].reverse());
    svg += text(570, 411, "与中间只有一块时相比", {...center, "font-size": 16, fill: color("muted")});
    const changed = h === 0 ? "俯视图变了" : h === 4 ? "主视图和左视图变了" : "三个视图都一样";
    svg += text(570, 442, changed, {...center, "font-size": 19, fill: color("blue")});
    return result(svg, "", [
      stat("积木总数 N", views.count),
      stat("从上面看，占用的格数", views.top.flat().filter(Boolean).length),
      stat("三视图与基准比较", changed)
    ], [
      "从上往下看，只判断格子有没有积木。沿正面或左侧观察，只能看见这个方向上各排中最高的一列。",
      "中间列从一块加到三块时，其他列已经投出了同样高的轮廓。三个视图都一样，积木总数仍然改变。"
    ], views, legend(["green", "固定积木"], ["pink", "可调整的一列"], ["blue", "视图中的占用格"]));
  }
};

export default [footballAngle, threeViews];
