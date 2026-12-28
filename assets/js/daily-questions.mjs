// A calendar day and a round select one reproducible problem in each subject.
// The chart, its accessible description, the answer and the working use the same data.
const tex = String.raw;
const math = value => "$" + value + "$";
const units = (value, symbol) => math(tex`${value}\,\mathrm{${symbol}}`);
const fraction = (a, b) => math(tex`\frac{${a}}{${b}}`);
const lab = (id, label) => ["year-archive/#" + id, label];
const physicsLab = (id, label) => ["physics-lab/#" + id, label];

function slope(n) {
  const run = 2 + n % 3;
  const magnitude = 2 + Math.floor(n / 3) % 3;
  const sign = Math.floor(n / 9) % 2 ? -1 : 1;
  const low = n % 2 + 1;
  const high = low + magnitude * run;
  const [a, b] = sign > 0 ? [low, high] : [high, low];
  const x = run + 1;
  return {
    prompt: "图中直线的斜率是多少？",
    graph: {kind: "slope", x1: 1, y1: a, x2: x, y2: b,
      alt: `直线经过点（1，${a}）和（${x}，${b}）。`},
    answer: math(sign * magnitude),
    wrong: [[math(-sign * magnitude), "两次相减要沿同一方向。"], [math(b - a), "还要除以横坐标的变化量。"]],
    hint: "从左边的点走到右边，纵坐标的变化量除以横坐标的变化量。",
    solution: tex`斜率 $k=\frac{${b}-${a}}{${x}-1}=${sign * magnitude}$。`,
    link: lab("linear", "调一调直线斜率")
  };
}

function axis(n) {
  const h = (n % 2 ? 1 : -1) * (1 + Math.floor(n / 2) % 3);
  const d = Math.abs(h) + 1 + Math.floor(n / 6) % 3;
  const a = h - d, b = h + d;
  return {
    prompt: "这条抛物线的对称轴是哪条直线？",
    graph: {kind: "axis", h, d, up: Math.floor(n / 3) % 2 === 0,
      alt: `抛物线与横轴交于（${a}，0）和（${b}，0）。`},
    answer: math("x=" + h),
    wrong: [[math("x=" + (-h)), "注意对称轴在原点的哪一侧。"], [math("x=" + d), "半个根间距还要加上左边的根。"]],
    hint: "连接两个零点，找这条线段的中点。",
    solution: tex`对称轴平分两根间的线段，$x=\frac{${a}+${b}}{2}=${h}$。`,
    link: lab("quadratic-roots", "试试改变两个零点")
  };
}

function triangle(n) {
  const [u, v, w] = [[3, 4, 5], [5, 12, 13], [8, 15, 17]][n % 3];
  const scale = 1 + Math.floor(n / 3) % 4;
  const a = u * scale, b = v * scale, c = w * scale;
  return {
    prompt: "这个直角三角形的斜边有多长？",
    graph: {kind: "triangle", a, b, alt: `两条直角边长分别为 ${a} 和 ${b}。`},
    answer: math(c),
    wrong: [[math(a + b), "两条直角边的长度不能直接相加。"], [math(b - a), "斜边应比每条直角边都长。"]],
    hint: "斜边的平方等于两条直角边的平方和。",
    solution: tex`由勾股定理，$c=\sqrt{${a}^2+${b}^2}=${c}$。`,
    link: lab("pythagoras", "看勾股定理的面积证明")
  };
}

function displacement(n) {
  const t = 2 * (2 + n % 3);
  const low = 1 + Math.floor(n / 3) % 4, high = low + 2 + n % 4;
  const [a, b] = n % 2 ? [low, high] : [high, low];
  const triangleArea = (high - low) * t / 2;
  const useInitial = b * t === triangleArea;
  return {
    prompt: "这段时间内，小车的位移是多少？",
    graph: {kind: "motion", x1: 0, y1: a, x2: t, y2: b,
      alt: `速度随时间线性变化。0 秒时为每秒 ${a} 米，${t} 秒时为每秒 ${b} 米。`},
    answer: units((a + b) * t / 2, "m"),
    wrong: [[units((useInitial ? a : b) * t, "m"), useInitial ? "不能把初速度当成全程的速度。" : "不能把末速度当成全程的速度。"], [units(triangleArea, "m"), "别漏掉下方矩形的面积。"]],
    hint: "在速度与时间图上，横轴上方的梯形面积就是这段位移。",
    solution: tex`平均速度乘以时间，$s=\frac{${a}+${b}}{2}\times ${t}=${(a + b) * t / 2}\,\mathrm{m}$。`,
    link: ["written/#velocity-reversal", "进阶练习 · 反向运动"]
  };
}

function resistance(n) {
  const i = 2 + n % 3, r = 3 + Math.floor(n / 3) % 6;
  const u = i * r;
  const ohm = value => math(value + tex`\,\Omega`);
  return {
    prompt: "由电压与电流图，求该定值电阻的阻值。",
    graph: {kind: "resistance", x1: 0, y1: 0, x2: i, y2: u,
      alt: `直线过原点，电流为 ${i} 安时电压为 ${u} 伏。`},
    answer: ohm(r),
    wrong: [[ohm(u), "纵轴读数表示电压。"], [ohm(u * i), "电压乘电流得到的是功率。"]],
    hint: "纵轴表示电压，横轴表示电流。求这条过原点直线的斜率。",
    solution: tex`由欧姆定律，$R=\frac{U}{I}=\frac{${u}}{${i}}=${r}\,\Omega$。`,
    link: physicsLab("circuit", "调节电路中的电阻")
  };
}

function wave(n) {
  const wavelength = 2 * (2 + n % 3), f = 2 + Math.floor(n / 3) % 6;
  const speed = wavelength * f;
  return {
    prompt: `波速为 ${units(speed, "m/s")}，这列波的频率是多少？`,
    graph: {kind: "wave", wavelength,
      alt: `同一时刻的波形，相邻两个波峰的位置分别是 ${wavelength / 2} 米和 ${1.5 * wavelength} 米。`},
    answer: units(f, "Hz"),
    wrong: [[units(2 * f, "Hz"), "波峰到相邻波谷只有半个波长。"], [units(speed * wavelength, "Hz"), "波速要除以波长。"]],
    hint: "先读相邻波峰的水平间距，再用波速除以这个波长。",
    solution: tex`波长 $\lambda=${1.5 * wavelength}-${wavelength / 2}=${wavelength}\,\mathrm{m}$，$f=\frac{${speed}}{${wavelength}}=${f}\,\mathrm{Hz}$。`,
    link: physicsLab("traveling-wave", "播放横波动画")
  };
}

function mean(n) {
  const m = 5 + n % 7;
  const data = [m - 2, m + 5, m - 1, m + 1, m - 3];
  if (Math.floor(n / 7) % 2) data.reverse();
  return {
    prompt: "这五天平均每天读了多少页书？",
    graph: {kind: "bars", data, alt: "五天的阅读页数依次为 " + data.join("、") + "。"},
    answer: math(m),
    wrong: [[math(m - 1), "这是中位数，平均数要考虑所有数据。"], [math(m + 1), "只用最大值和最小值会漏掉另外三天。"]],
    hint: "把每根柱子看成一摞书页，想想怎样把五摞平均分。",
    solution: tex`总计 $${data.join("+")}=${m * 5}$ 页，平均每天 $${m * 5}\div 5=${m}$ 页。`,
    link: lab("mean-median", "比较平均数和中位数")
  };
}

function median(n) {
  const m = 4 + n % 8, gap = 3 + Math.floor(n / 8) % 3;
  const data = [m - 2, m - 1, m, m, m + 1, m + 1, m + 1 + gap];
  return {
    prompt: "每个点代表一名学生，这组分数的中位数是多少？",
    graph: {kind: "dots", data, alt: "七名学生的分数为 " + data.join("、") + "。"},
    answer: math(m),
    wrong: [[math(m - 1), "重复出现的分数也要逐个计数。"], [math(m + 1), "数到正中间时，左右应各有三个点。"]],
    hint: "从左到右数点。同一个分数上方有几个点，就要数几次。",
    solution: tex`共有 $7$ 个数，排好序后第 $\frac{7+1}{2}=4$ 个数是 $${m}$。`,
    link: lab("mean-median", "移动数据看中位数")
  };
}

function chance(n) {
  const hits = 3 + n % 7 + (Math.floor(n / 7) % 2 ? 8 : 0);
  return {
    prompt: "随机抽出一个球，抽到带星号的球的概率是多少？",
    graph: {kind: "chance", hits, alt: `一共 20 个球，其中 ${hits} 个带星号，每个球被抽到的机会相同。`},
    answer: fraction(hits, 20),
    wrong: [[fraction(20 - hits, 20), "你算出了抽到普通球的概率。"], [fraction(hits, 20 + hits), "总数里已经包含带星号的球。"]],
    hint: "每个球被抽到的机会相同。分母是所有球的个数，分子只数带星号的球。",
    solution: `共有 $20$ 个等可能的结果，其中 $${hits}$ 个符合条件，所以概率是 ${fraction(hits,20)}。`,
    link: lab("conditional-probability", "试试改变抽取范围")
  };
}

const generators = {
  math: [slope, axis, triangle],
  physics: [displacement, wave, resistance],
  stats: [mean, median, chance]
};

export function dailyQuestion(subject, date, round = 0) {
  const day = Date.parse(date + "T00:00:00Z") / 86400000;
  const topics = generators[subject];
  const kind = (day + round) % topics.length;
  const sequence = Math.floor(day / topics.length) + Math.floor(round / topics.length) + (round % topics.length) * 5;
  const q = topics[kind](sequence);
  const choices = q.wrong.map(([label, feedback]) => ({label, feedback}));
  if ((kind + sequence) % 2) choices.reverse();
  const correct = (day + round + Math.floor(sequence / 3) + Object.keys(generators).indexOf(subject)) % 3;
  choices.splice(correct, 0, {label: q.answer});
  return {...q, choices, correct};
}
