import {circle, color, control, fmt, legend, rect, result, stat, tag, text} from "./math-studio-core.mjs?v=school3";
import {sampleSquare} from "./math-studio-numerics.mjs?v=school3";

const center = {"text-anchor": "middle"};
const level = "初等数学";
const islands = [[232, 233], [232, 88], [232, 378], [560, 233]];
const islandNames = ["A", "B", "C", "D"];
const bridges = [
  {id: 1, ends: [0, 1], bend: [110, 154]},
  {id: 2, ends: [0, 1], bend: [348, 153]},
  {id: 3, ends: [0, 2], bend: [107, 302]},
  {id: 4, ends: [0, 2], bend: [349, 309]},
  {id: 5, ends: [0, 3], bend: [396, 233]},
  {id: 6, ends: [1, 3], bend: [475, 70]},
  {id: 7, ends: [2, 3], bend: [475, 395]}
];

function bridgeWalk(active, start) {
  const remaining = new Set(active);
  const stack = [{island: start, bridge: 0}];
  const route = [];
  while (stack.length) {
    const current = stack.at(-1).island;
    const bridge = active.find(edge => remaining.has(edge) && edge.ends.includes(current));
    if (bridge) {
      remaining.delete(bridge);
      stack.push({island: bridge.ends.find(i => i !== current), bridge: bridge.id});
    } else {
      route.push(stack.pop());
    }
  }
  return route.reverse();
}

const sevenBridges = {
  id: "seven-bridges",
  title: "七桥谜题：能不能一笔走完？",
  shortcut: "七桥一笔画",
  category: "数与图形",
  level,
  symbolTex: "\\deg(v)",
  summary: "每座桥只能过一次。关闭任意一座桥，再试试有没有一条走遍剩余桥的路线。",
  question: "先数一数每块陆地连着几座桥。为什么连着奇数座桥的陆地只能做起点或终点？",
  keywords: "柯尼斯堡 七桥 哥尼斯堡 欧拉路 一笔画 图论 度数 奇点 seven bridges euler trail",
  animate: "progress",
  controls: [
    control("closed", "关闭的桥号（0 为全开）", 0, 7, 1, 0),
    control("progress", "走桥进度", 0, 100, 1, 0, {unit: "%"})
  ],
  presets: [
    {label: "七桥都开", values: {closed: 0}},
    {label: "关掉一号桥", values: {closed: 1}},
    {label: "看一条完整路线", values: {closed: 1, progress: 100}}
  ],
  tex: () => "\\text{连通图能一笔画}\\iff\\#\\{v:\\deg(v)\\text{ 为奇数}\\}\\in\\{0,2\\}",
  render({closed, progress}) {
    const active = bridges.filter(edge => edge.id !== closed);
    const degree = islands.map((_, i) => active.filter(edge => edge.ends.includes(i)).length);
    const odd = degree.map((d, i) => d % 2 ? i : -1).filter(i => i !== -1);
    const route = odd.length === 2 ? bridgeWalk(active, odd[0]) : [];
    const steps = route.length ? Math.floor((route.length - 1) * progress / 100) : 0;
    const visited = new Set(route.slice(1, steps + 1).map(stop => stop.bridge));
    const current = route[steps]?.island;
    let svg = "";
    for (const bridge of bridges) {
      const [[x1, y1], [x2, y2]] = bridge.ends.map(i => islands[i]);
      const [qx, qy] = bridge.bend;
      const isClosed = bridge.id === closed;
      const name = isClosed ? "muted" : visited.has(bridge.id) ? "blue" : "gold";
      svg += tag("path", {
        d: "M" + x1 + " " + y1 + "Q" + qx + " " + qy + " " + x2 + " " + y2,
        fill: "none", stroke: color(name), "stroke-width": visited.has(bridge.id) ? 8 : 5,
        "stroke-linecap": "round", ...(isClosed ? {"stroke-opacity": .48, "stroke-dasharray": "8 7"} : {})
      });
      const labelX = (x1 + 2 * qx + x2) / 4;
      const labelY = (y1 + 2 * qy + y2) / 4;
      svg += circle(labelX, labelY, 13, "surface", {stroke: color(name), "stroke-width": 2});
      svg += text(labelX, labelY + 5, bridge.id, {...center, "font-size": 16, fill: color(name)});
    }
    for (let i = 0; i < islands.length; i++) {
      const [x, y] = islands[i];
      const name = degree[i] % 2 ? "pink" : "green";
      if (i === current) svg += circle(x, y, 38, "blue", {"fill-opacity": .14, stroke: color("blue"), "stroke-width": 2});
      svg += circle(x, y, 30, "surface", {stroke: color(name), "stroke-width": 3.5});
      svg += text(x, y - 2, islandNames[i], {...center, "font-size": 24, fill: color(name)});
      svg += text(x, y + 16, "度数 " + degree[i], {...center, "font-size": 13, fill: color(name)});
    }
    const status = route.length === 0 ? "有四个奇点，做不到一笔画" :
      steps === active.length ? "所有桥恰好走了一次" : "从蓝环标出的陆地继续走桥";
    svg += text(380, 32, status, {...center, "font-size": 20});
    const bridgeOrder = route.slice(1).map(stop => stop.bridge);
    svg += text(380, 450, steps > 0 ? "已经走过的桥号：" + bridgeOrder.slice(0, steps).join(" → ") :
      "数字是桥号，每块陆地里的度数是未关闭的桥数", {...center, "font-size": 16, fill: color("muted")});

    return result(svg, "", [
      stat("开放的桥", active.length),
      stat("度数为奇数的陆地", odd.length),
      stat("能否一笔走完", route.length ? "可以" : "不可以"),
      stat("已走过的桥", steps)
    ], [
      "经过某块陆地时，走进来和走出去的两座桥成对出现。度数为奇数的陆地只能担任起点或终点，最多有两个。",
      route.length ? "关闭一座桥后，仍能在四块陆地之间通行，且恰有两个奇点。拖动进度，沿着一条可行路线走一遍。" :
        "原题中四块陆地都是奇点。关闭任意一座桥，会同时改变它所连接的两块陆地的度数。"
    ], {degree, odd, route, bridgeOrder, steps, closed}, legend(["pink", "奇点"], ["green", "偶点"], ["blue", "已走过的桥"], ["muted", "关闭的桥"]));
  }
};

const daysPerMonth = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const monthNames = ["一月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "十一月", "十二月"];

const birthdayMatch = {
  id: "birthday-match",
  title: "生日巧合：全班有人同一天生日吗？",
  shortcut: "生日巧合",
  category: "概率与统计",
  level,
  symbolTex: "1-\\prod_{i=0}^{n-1}\\!\\left(1-\\frac{i}{365}\\right)",
  summary: "把随机生日标在一张日历上。试着改变班级人数，再换几组同学。",
  question: "只选一组同学，可能一次也没撞上。全班有多少人时，至少两人同生日的理论概率第一次超过一半？",
  keywords: "生日悖论 生日巧合 概率 补集 随机 日历 birthday paradox random probability",
  animate: "n",
  controls: [control("n", "班级人数 n", 1, 60, 1, 23), control("group", "模拟组编号", 1, 24, 1, 1)],
  presets: [
    {label: "小组活动", values: {n: 8}},
    {label: "二十三人", values: {n: 23}},
    {label: "换一个班", values: {n: 23, group: 11}},
    {label: "全年级聚会", values: {n: 60}}
  ],
  tex: () => "P(\\text{至少两人同生日})=1-\\prod_{i=0}^{n-1}\\frac{365-i}{365}",
  render({n, group}) {
    const birthdays = sampleSquare(Math.imul(group, 0x9e3779b9), n).map(({x}) => Math.floor(365 * x));
    const counts = new Uint8Array(365);
    let allDifferent = 1;
    birthdays.forEach(day => counts[day]++);
    for (let i = 0; i < n; i++) allDifferent *= (365 - i) / 365;
    const probability = 1 - allDifferent;
    const duplicateDays = counts.filter(count => count > 1).length;
    const gridX = 91, gridY = 85, columnWidth = 20, rowHeight = 25;
    let svg = text(380, 34, "全班的生日落在哪些日期？", {...center, "font-size": 19});
    for (const day of [1, 5, 10, 15, 20, 25, 30]) {
      svg += text(gridX + (day - .5) * columnWidth, gridY - 12, day, {...center, "font-size": 14, fill: color("muted")});
    }
    let index = 0;
    for (const [month, dayCount] of daysPerMonth.entries()) {
      const y = gridY + month * rowHeight;
      svg += text(gridX - 12, y + 15, monthNames[month], {"text-anchor": "end", "font-size": 14, fill: color("muted")});
      for (let day = 0; day < dayCount; day++) {
        const count = counts[index++];
        svg += rect(gridX + day * columnWidth, y, columnWidth - 3, rowHeight - 4,
          count > 1 ? "pink" : count === 1 ? "blue" : "grid", {rx: 3});
      }
    }
    svg += text(380, 430, duplicateDays ? "本组出现了同生日的同学" : "本组没有同生日的同学", {...center, "font-size": 18, fill: color(duplicateDays ? "pink" : "muted")});
    return result(svg, "", [
      stat("班级人数", n),
      stat("理论上至少两人同生日", fmt(probability * 100, 2) + "%"),
      stat("本组发生重复的日期数", duplicateDays),
      stat("本组不同的生日数", counts.filter(count => count > 0).length)
    ], [
      "每个小格代表一个日期。蓝格有一人，粉格有两人或更多。更换模拟组编号，可以比较人数相同的不同样本。",
      "假设生日独立且在 365 天内等可能，先乘出所有人生日互不相同的概率，再用一减去它。图中只展示一次模拟结果。"
    ], {birthdays, probability, duplicateDays}, legend(["grid", "无人生日"], ["blue", "一人生日"], ["pink", "至少两人同生日"]));
  }
};

export default [sevenBridges, birthdayMatch];
