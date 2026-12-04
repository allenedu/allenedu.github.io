import {clamp, formatNumber as fmt} from "./physics-studio-models.mjs?v=2";

export const sceneWidth = 700;
export const sceneHeight = 350;

const colors = {
  light: {paper: "#f3f9f8", grid: "#dcebe7", ink: "#173d39", muted: "#506d67", teal: "#087f72",
    pale: "#b7ebe0", blue: "#2469aa", water: "#d4eaf6", gold: "#a46016", red: "#b64455", warm: "#f7dfc5", surface: "#ffffff"},
  dark: {paper: "#152d2d", grid: "#284542", ink: "#edf9f5", muted: "#abc7bf", teal: "#88e3ca",
    pale: "#27594f", blue: "#88bfff", water: "#1b4560", gold: "#f1c180", red: "#f19da7", warm: "#643c2c", surface: "#193635"}
};

function pen(ctx, c) {
  function path(points, color = c.muted, width = 2, dash = []) {
    if (points.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  function fillPath(points, color) {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }
  function rect(x, y, w, h, fill, stroke, radius = 0) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    if (fill) {ctx.fillStyle = fill; ctx.fill();}
    if (stroke) {ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke();}
  }
  function dot(x, y, radius, fill, stroke) {
    if (radius <= 0) return;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * Math.PI);
    if (fill) {ctx.fillStyle = fill; ctx.fill();}
    if (stroke) {ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke();}
  }
  function ellipse(x, y, rx, ry, color) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.6;
    ctx.stroke();
  }
  function label(text, x, y, align = "left", color = c.ink, size = 16) {
    ctx.fillStyle = color;
    ctx.font = "600 " + size + "px system-ui, sans-serif";
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    ctx.fillText(String(text), x, y);
  }
  function arrow(from, to, color = c.teal, width = 2.5) {
    const [x, y] = to;
    const angle = Math.atan2(y - from[1], x - from[0]);
    const size = Math.min(11, Math.hypot(x - from[0], y - from[1]) / 2);
    if (size < 1) return;
    path([from, to], color, width);
    fillPath([to, [x - size * Math.cos(angle - .45), y - size * Math.sin(angle - .45)],
      [x - size * Math.cos(angle + .45), y - size * Math.sin(angle + .45)]], color);
  }
  function clip(x, y, width, height, paint) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, width, height);
    ctx.clip();
    paint();
    ctx.restore();
  }
  return {ctx, c, path, rect, dot, label, arrow, ellipse, clip, fillPath};
}

function points(count, getPoint) {
  return Array.from({length: count + 1}, (_, i) => getPoint(i / count));
}

function angleArc(d, [x, y], radius, from, sweep, color) {
  if (Math.abs(sweep) < .01) return;
  d.path(points(24, f => [x + radius * Math.cos(from + f * sweep),
    y + radius * Math.sin(from + f * sweep)]), color, 1.9);
}

function along(route, fraction) {
  const lengths = route.slice(1).map((to, i) => Math.hypot(to[0] - route[i][0], to[1] - route[i][1]));
  let distance = clamp(fraction, 0, 1) * lengths.reduce((sum, length) => sum + length, 0);
  for (const [i, length] of lengths.entries()) {
    if (distance <= length && length > 0) {
      const part = distance / length;
      return [route[i][0] + part * (route[i + 1][0] - route[i][0]),
        route[i][1] + part * (route[i + 1][1] - route[i][1])];
    }
    distance -= length;
  }
  return route[route.length - 1];
}

function movingDots(d, route, elapsed, count, rate, color) {
  for (let i = 0; i < count; i++) {
    const part = (elapsed * rate + i / count) % 1;
    d.dot(...along(route, part), 4.2, color);
  }
}

function chart(d, {x, y, width, height, xMin = 0, xMax, yMin = 0, yMax, xLabel, yLabel}) {
  const {c} = d;
  const map = (a, b) => [x + width * (a - xMin) / (xMax - xMin), y + height * (1 - (b - yMin) / (yMax - yMin))];
  for (let i = 0; i <= 4; i++) {
    const a = x + i * width / 4, b = y + i * height / 4;
    d.path([[a, y], [a, y + height]], c.grid, 1);
    d.path([[x, b], [x + width, b]], c.grid, 1);
  }
  d.path([[x, y], [x, y + height], [x + width, y + height]], c.muted, 1.4);
  d.label(yLabel, x, y - 17, "left", c.muted, 14);
  d.label(xLabel, x + width, y + height + 37, "right", c.muted, 14);
  d.label(fmt(yMax, 1), x - 9, y, "right", c.muted, 14);
  d.label(fmt(yMin, 1), x - 9, y + height, "right", c.muted, 14);
  d.label(fmt(xMin, 1), x, y + height + 16, "center", c.muted, 14);
  d.label(fmt(xMax, 1), x + width, y + height + 16, "center", c.muted, 14);
  return map;
}

function wheel(d, x, y, radius, angle) {
  const {c} = d;
  d.dot(x, y, radius, c.ink, c.surface);
  const spoke = radius * 0.52;
  d.path([[x - spoke * Math.cos(angle), y - spoke * Math.sin(angle)],
    [x + spoke * Math.cos(angle), y + spoke * Math.sin(angle)]], c.surface, 1.6);
}

const wavePixels = new WeakMap();
const waveColors = Array.from({length: 97}, (_, i) => {
  const value = i / 48 - 1;
  const weight = Math.abs(value) ** 0.68;
  const edge = value < 0 ? [164, 111, 252] : [104, 255, 213];
  return [13, 25, 47].map((channel, j) => Math.round(channel + weight * (edge[j] - channel)));
});

function waveTexture(d, model, frame) {
  let raster = wavePixels.get(d.ctx);
  if (!raster) {
    const canvas = d.ctx.canvas.ownerDocument.createElement("canvas");
    canvas.width = model.columns;
    canvas.height = model.rows;
    const ctx = canvas.getContext("2d");
    raster = {canvas, ctx, image: ctx.createImageData(model.columns, model.rows)};
    wavePixels.set(d.ctx, raster);
  }
  const data = raster.image.data;
  for (let i = 0; i < model.field.length; i += 2) {
    const value = (model.field[i] * frame.cosine - model.field[i + 1] * frame.sine) / 1.2;
    const rgb = waveColors[Math.round(48 * (1 + clamp(value, -1, 1)))];
    data[2 * i] = rgb[0];
    data[2 * i + 1] = rgb[1];
    data[2 * i + 2] = rgb[2];
    data[2 * i + 3] = 255;
  }
  raster.ctx.putImageData(raster.image, 0, 0);
  return raster.canvas;
}

const scenes = {
  projectile(d, m, p, s, t) {
    const {c} = d;
    const scale = Math.min(570 / m.range, 206 / m.height);
    const origin = [62, 293];
    const xy = ({x, y}) => [origin[0] + scale * x, origin[1] - scale * y];
    const xEnd = m.range;
    const yStep = (origin[1] - 57) / scale / 4;
    for (let i = 1; i <= 4; i++) {
      const [x] = xy({x: xEnd * i / 4, y: 0});
      const [, y] = xy({x: 0, y: yStep * i});
      d.path([[x, 57], [x, origin[1]]], c.grid, 1);
      d.path([[origin[0], y], [655, y]], c.grid, 1);
      d.label(fmt(xEnd * i / 4, 1), x, 313, "center", c.muted, 14);
      d.label(fmt(yStep * i, 1), 53, y, "right", c.muted, 14);
    }
    d.arrow(origin, [668, origin[1]], c.muted, 1.5);
    d.arrow(origin, [origin[0], 44], c.muted, 1.5);
    d.label("高度 / m", 30, 25, "left", c.muted, 15);
    d.label("水平距离 / m", 655, 330, "right", c.muted, 15);
    d.path(points(100, f => xy(m.position(f * m.duration))), c.blue, 2.4, [6, 5]);
    d.path(points(75, f => xy(m.position(f * t))), c.teal, 3.6);
    const peak = xy(m.position(m.duration / 2));
    d.dot(...peak, 4.5, c.surface, c.blue);
    d.label("最高点", peak[0], peak[1] - 17, "center", c.blue, 15);
    const now = xy(s);
    d.arrow(now, [now[0] + s.vx * 2, now[1] - s.vy * 2], c.gold);
    d.dot(...now, 8, c.teal, c.surface);
  },

  pendulum(d, m, p, s) {
    const {c} = d;
    const pivot = [350, 57], length = 87 + p.length * 62;
    const end = a => [pivot[0] + length * Math.sin(a), pivot[1] + length * Math.cos(a)];
    d.rect(268, 33, 164, 13, c.pale, c.teal, 5);
    d.path([[350, 44], pivot], c.ink, 4);
    d.path([pivot, [350, 312]], c.muted, 1.5, [5, 6]);
    d.path(points(40, f => end((2 * f - 1) * m.amplitude)), c.blue, 2.8, [5, 5]);
    d.dot(...end(-m.amplitude), 12, null, c.grid);
    d.dot(...end(m.amplitude), 12, null, c.grid);
    d.path([pivot, end(s.angle)], c.teal, 3);
    d.dot(...pivot, 6, c.ink);
    d.dot(...end(s.angle), 14, c.gold, c.surface);
    d.label("平衡位置", 350, 329, "center", c.muted, 15);
    d.label("固定支点", 174, 41, "left", c.muted, 16);
    d.label("左侧极限", 162, 183, "center", c.blue, 16);
    d.label("右侧极限", 540, 183, "center", c.blue, 16);
  },

  buoyancy(d, m, p, s) {
    const {c} = d;
    const water = 120, bottom = 307, center = 284;
    const scale = (bottom - water) / m.floor, side = m.side * scale;
    d.rect(97, water, 372, bottom - water, c.water);
    for (let y = water + 27; y < bottom; y += 28) d.path([[100, y], [466, y]], c.grid, 1);
    d.path([[97, 83], [97, bottom], [469, bottom], [469, 83]], c.muted, 3);
    d.path([[97, water], [469, water]], c.blue, 2.7);
    d.label("液面", 116, water - 15, "left", c.blue);
    const y = water + s.depth * scale - side;
    d.rect(center - side / 2, y, side, side, c.warm, c.gold, 5);
    if (s.fraction > 0) d.rect(center - side / 2 + 2, Math.max(water, y + 1), side - 4, Math.max(1, side * s.fraction - 2), c.pale);
    d.label("方块", center, y + side / 2, "center");
    d.path([[521, 181], [640, 181]], c.muted, 1.5, [4, 5]);
    d.dot(546, 181, 4.5, c.blue);
    d.dot(617, 181, 4.5, c.gold);
    d.arrow([546, 181], [546, 181 - s.force * .77], c.blue, 3);
    d.arrow([617, 181], [617, 181 + m.weight * .77], c.gold, 3);
    d.label("浮力", 546, 82, "center", c.blue);
    d.label("重力", 617, 290, "center", c.gold);
  },

  collision(d, m, p, s, t) {
    const {c} = d;
    const samples = [m.position(0), m.position(m.impact), m.position(m.duration)];
    const positions = samples.flatMap(({x1, x2}) => [x1, x2]);
    const left = Math.min(...positions), right = Math.max(...positions);
    const scale = 552 / (right - left + 2 * m.carLength);
    const x = position => 74 + scale * (position - left + m.carLength);
    const base = 214, width = m.carLength * scale;
    d.rect(36, base + 1, 628, 20, c.grid, null, 5);
    d.path([[37, base], [663, base]], c.muted, 3);
    for (let i = 49; i < 655; i += 27) d.path([[i, base + 18], [i + 8, base + 6]], c.muted);
    const paintCar = (position, velocity, fill, accent, name, textY) => {
      const center = x(position);
      const radius = Math.min(11, width * 0.19);
      d.rect(center - width / 2, base - 38, width, 26, fill, accent, 5);
      d.rect(center - width * .29, base - 49, width * .58, 13, fill, accent, 4);
      for (const side of [-1, 1]) wheel(d, center + side * width * .28, base - radius, radius, position * scale / radius);
      d.arrow([center, textY + 22], [clamp(center + 16 * velocity, 39, 661), textY + 22], accent, 2.8);
      d.label(name, center, textY, "center", accent);
    };
    paintCar(s.x1, s.v1, c.pale, c.teal, "左车", 109);
    paintCar(s.x2, s.v2, c.warm, c.gold, "右车", 138);
    const glow = Math.max(0, 1 - Math.abs(t - m.impact) / (m.duration * .048));
    if (glow > 0) {
      const cx = (x(s.x1) + x(s.x2)) / 2;
      d.ctx.save();
      d.ctx.globalAlpha = glow;
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        const ray = r => [cx + r * Math.cos(a), base - 29 + r * Math.sin(a)];
        d.path([ray(12), ray(33 - 11 * glow)], c.gold, 3.2);
      }
      d.ctx.restore();
    }
    d.label(t < m.impact ? "碰撞前" : "碰撞后", 350, 48, "center", c.ink, 19);
    d.label("系统动能", 57, 283, "left", c.muted);
    d.rect(162, 271, 383, 23, c.grid, null, 8);
    const length = 383 * clamp(s.energy / m.initialEnergy, 0, 1);
    if (length > 0) d.rect(162, 271, length, 23, c.teal, null, Math.min(8, length / 2));
    d.label(fmt(100 * s.energy / m.initialEnergy, 1) + "%", 636, 283, "right", c.teal, 18);
    d.label("以碰前动能为 100%", 161, 321, "left", c.muted, 14);
  },

  spring(d, m, p, s) {
    const {c} = d;
    const balance = 281, springY = 172, floor = 221;
    const center = balance + 232 * s.x;
    d.path([[52, floor], [452, floor]], c.muted, 3);
    d.rect(57, 117, 21, 104, c.grid, c.muted, 4);
    d.path([[balance, 89], [balance, 243]], c.muted, 1.6, [5, 6]);
    d.label("平衡位置", balance, 271, "center", c.muted);
    const reach = center - 29;
    d.path(points(130, f => [78 + (reach - 78) * f,
      springY + 16 * Math.sin(18 * Math.PI * f) * Math.sin(Math.PI * f) ** .28]), c.blue, 3.5);
    d.rect(center - 30, 150, 60, 45, c.pale, c.teal, 8);
    for (const side of [-1, 1]) wheel(d, center + side * 17, 208, 11, s.x * 18);
    d.arrow([center, 111], [clamp(center + 18 * s.v, 90, 439), 111], c.gold, 3.1);
    d.label("速度方向", 67, 76, "left", c.gold, 15);
    d.path([[486, 57], [486, 286]], c.grid, 2);
    const gauge = (value, y, color, name) => {
      d.label(name, 521, y - 20, "left", color);
      d.rect(521, y, 124, 19, c.grid, null, 6);
      const length = 124 * clamp(value / m.energy, 0, 1);
      if (length > .1) d.rect(521, y, length, 19, color, null, Math.min(6, length / 2));
    };
    gauge(s.kinetic, 130, c.teal, "动能");
    gauge(s.elastic, 216, c.gold, "弹性势能");
  },

  "traveling-wave"(d, m, p, s, t) {
    const {c} = d;
    const left = 48, width = 598, mid = 176;
    const length = m.wavelength * 2.7;
    const scale = 220;
    const toX = x => left + width * x / length;
    const y = x => mid - scale * m.profile(x, t);
    d.arrow([left, mid], [674, mid], c.muted, 1.5);
    d.path(points(180, f => [left + f * width, y(f * length)]), c.teal, 3.5);
    const marker = length * .44, x = toX(marker);
    d.path([[x, 65], [x, 289]], c.blue, 1.6, [4, 5]);
    d.dot(x, y(marker), 9, c.gold, c.surface);
    d.label("同一个质点", x, 311, "center", c.gold);
    const peak = ((s.phase % 1) + .25) * m.wavelength;
    const markA = toX(peak), markB = toX(peak + m.wavelength);
    d.path([[markA, 54], [markB, 54]], c.blue, 1.9);
    d.path([[markA, 48], [markA, 60]], c.blue);
    d.path([[markB, 48], [markB, 60]], c.blue);
    d.label("一段波长", (markA + markB) / 2, 35, "center", c.blue, 15);
    d.label("传播方向", 643, 311, "right", c.muted, 15);
  },

  "standing-wave"(d, m, p, s) {
    const {c} = d;
    const left = 54, width = 592, mid = 163;
    d.rect(left - 16, 110, 16, 110, c.pale, c.muted, 4);
    d.rect(left + width, 110, 16, 110, c.pale, c.muted, 4);
    const at = (f, phase) => [left + width * f, mid - 92 * Math.sin(Math.PI * p.mode * f) * phase];
    d.path([[left, mid], [left + width, mid]], c.muted, 1.3);
    d.path(points(160, f => at(f, 1)), c.blue, 2, [5, 5]);
    d.path(points(160, f => at(f, -1)), c.blue, 2, [5, 5]);
    d.path(points(160, f => at(f, s.phase)), c.teal, 3.8);
    for (let i = 0; i <= p.mode; i++) d.dot(...at(i / p.mode, 0), 5.5, c.red, c.surface);
    for (let i = 0; i < p.mode; i++) d.dot(...at((i + .5) / p.mode, s.phase), 5.5, c.gold, c.surface);
    d.dot(166, 301, 5, c.red); d.label("波节固定不动", 181, 301, "left", c.muted);
    d.dot(407, 301, 5, c.gold); d.label("波腹振幅最大", 422, 301, "left", c.muted);
  },

  doppler(d, m, p, s) {
    const {c} = d;
    const mid = 171, scale = .82;
    const x = value => 350 + value * scale;
    d.path([[55, mid], [645, mid]], c.muted, 1.3, [5, 5]);
    d.clip(23, 34, 654, 260, () => {
      for (let i = Math.floor(s.time / m.emissionGap); i > Math.floor(s.time / m.emissionGap) - 9; i--) {
        const emitted = i * m.emissionGap, radius = (s.time - emitted) * m.waveSpeed * scale;
        d.dot(x(m.sourceX(emitted)), mid, radius, null, c.blue);
      }
      const center = x(m.sourceX(s.time));
      d.dot(center, mid, 12, c.teal, c.surface);
      if (p.speed > 0) d.arrow([center, mid - 27], [center + 41, mid - 27], c.teal);
      d.label("声源", center, mid + 30, "center", c.teal);
    });
    d.dot(58, mid, 8, c.gold, c.surface);
    d.dot(644, mid, 8, c.gold, c.surface);
    d.label("后方观察者", 58, 318, "left", c.muted, 15);
    d.label("前方观察者", 644, 318, "right", c.muted, 15);
  },

  interference(d, m, p, s) {
    const {c} = d;
    const left = 36, top = 14, width = 628, height = 292;
    const middleX = left + width / 2, middleY = top + height / 2;
    d.ctx.drawImage(waveTexture(d, m, s), left, top, width, height);
    d.path([[middleX, top + 10], [middleX, top + height - 10]], "#c5d4e7", 1.2, [4, 6]);
    for (const side of [-1, 1]) {
      const x = middleX + side * width * p.spacing / (2 * m.width);
      d.dot(x, middleY, 10, "#172940", "#e5fff9");
      d.dot(x, middleY, 4, "#adffe4");
      d.rect(x - 37, middleY - 39, 74, 23, "#172940", null, 5);
      d.label(side < 0 ? "振源一" : "振源二", x, middleY - 27, "center", "#e5fff9", 14);
    }
    const sensor = middleY + height * m.probeY / m.height;
    d.dot(middleX, sensor, 6, "#f6d48b", "#162238");
    d.rect(middleX + 11, sensor - 12, 72, 24, "#172940", null, 5);
    d.label("观测点", middleX + 47, sensor, "center", "#ffe2a3", 14);
    const legend = d.ctx.createLinearGradient(254, 0, 446, 0);
    legend.addColorStop(0, "#a46ffc");
    legend.addColorStop(.5, "#0d192f");
    legend.addColorStop(1, "#68ffd5");
    d.rect(254, 324, 192, 11, legend, null, 5);
    d.label("波谷", 239, 329, "right", c.muted, 14);
    d.label("波峰", 461, 329, "left", c.muted, 14);
  },

  echo(d, m, p, s, t) {
    const {c} = d;
    const emitter = [105, 148], px = 3.9, wall = emitter[0] + px * p.distance;
    d.rect(42, 41, 616, 189, c.surface, c.grid, 10);
    d.path([[emitter[0], emitter[1]], [wall, emitter[1]]], c.muted, 1, [4, 6]);
    d.clip(43, 42, wall - 43, 186, () => {
      const radius = s.radius * px;
      for (let i = 2; i >= 0; i--) {
        d.ctx.globalAlpha = 1 - i * .26;
        d.dot(...emitter, radius - i * 16, null, c.blue);
        if (s.reflected) d.dot(2 * wall - emitter[0], emitter[1], radius - i * 16, null, c.gold);
      }
      d.ctx.globalAlpha = 1;
    });
    d.rect(wall, 42, 12, 186, c.grid, c.muted, 2);
    d.dot(...emitter, 13, s.returned ? c.gold : c.teal, c.surface);
    d.dot(...emitter, 4, c.surface);
    d.label("发射与接收", 63, 192, "left", c.teal, 15);
    d.label("墙面", wall + 7, 24, "center", c.muted, 15);
    const stages = [[122, 0, "发射脉冲"], [350, m.wallTime, "到达墙面"], [577, m.returnTime, "收到回声"]];
    d.path([[122, 278], [577, 278]], c.grid, 5);
    d.path([[122, 278], [122 + 455 * clamp(t / m.returnTime, 0, 1), 278]], c.teal, 4);
    for (const [x, endTime, label] of stages) {
      d.dot(x, 278, 7.5, t >= endTime ? c.teal : c.grid, c.surface);
      d.label(label, x, 312, "center", t >= endTime ? c.teal : c.muted);
    }
  },

  mirror(d, m, p, s) {
    const {c} = d;
    const cx = 350, cy = 229, distance = 172;
    const hit = [cx, cy], incoming = [cx - distance * Math.sin(m.incident), cy - distance * Math.cos(m.incident)];
    const outgoing = [2 * cx - incoming[0], incoming[1]];
    d.rect(106, cy, 488, 16, c.pale, c.teal, 4);
    d.path([[cx, 34], [cx, cy + 21]], c.muted, 1.5, [5, 5]);
    d.label("法线", cx + 12, 27, "left", c.muted);
    d.label("镜面", cx, 271, "center", c.muted);
    d.arrow(incoming, hit, c.blue, 3);
    d.arrow(hit, outgoing, c.gold, 2.8);
    angleArc(d, hit, 40, -Math.PI / 2, -m.incident, c.blue);
    angleArc(d, hit, 40, -Math.PI / 2, m.incident, c.gold);
    d.dot(...along([incoming, hit, outgoing], s.phase), 7, c.red, c.surface);
    d.label("入射光", Math.min(incoming[0] - 20, cx - 50), 310, "center", c.blue);
    d.label("反射光", Math.max(outgoing[0] + 20, cx + 50), 310, "center", c.gold);
  },

  refraction(d, m, p, s) {
    const {c} = d;
    const cx = 350, cy = 176, length = 144;
    const incoming = [cx - length * Math.sin(m.incident), cy - length * Math.cos(m.incident)];
    const hit = [cx, cy];
    const outgoing = m.total
      ? [2 * cx - incoming[0], incoming[1]]
      : [cx + length * Math.sin(m.refracted), cy + length * Math.cos(m.refracted)];
    d.rect(24, cy, 652, 148, c.water, null, 7);
    d.path([[25, cy], [675, cy]], c.blue, 1.8);
    d.path([[cx, 27], [cx, 326]], c.muted, 1.5, [5, 6]);
    d.label("入射介质", 52, 53, "left", c.blue);
    d.label("透射介质", 52, cy + 31, "left", c.blue);
    d.label("法线", cx + 13, 39, "left", c.muted, 15);
    d.arrow(incoming, hit, c.teal, 3.4);
    d.arrow(hit, outgoing, m.total ? c.red : c.gold, 3.1);
    angleArc(d, hit, 35, -Math.PI / 2, -m.incident, c.teal);
    angleArc(d, hit, 39, m.total ? -Math.PI / 2 : Math.PI / 2,
      m.total ? m.incident : -m.refracted, m.total ? c.red : c.gold);
    const nOut = m.total ? p.first : p.second;
    const incidentFraction = p.first / (p.first + nOut);
    const light = s.phase < incidentFraction ? along([incoming, hit], s.phase / incidentFraction)
      : along([hit, outgoing], (s.phase - incidentFraction) / (1 - incidentFraction));
    d.dot(...light, 6.6, c.surface, c.teal);
    d.label(m.total ? "发生全反射" : "折射光路", 660, 314, "right", m.total ? c.red : c.ink, 18);
  },

  lens(d, m, p, s) {
    const {c} = d;
    const cx = 350, y = 161, height = 43;
    const extent = 1.14 * Math.max(p.object, 2.05 * p.focal, Math.min(68, Math.abs(m.image ?? 0)));
    const dx = 282 / extent, project = value => cx + value * dx;
    const right = (663 - cx) / dx;
    const objectTop = [project(-p.object), y - height];
    const center = [cx, y], near = [cx, y - height];
    const afterParallel = x => y - height + height * x / p.focal;
    const afterCenter = x => y + height * x / p.object;
    d.path([[31, y], [669, y]], c.muted, 1.4, [5, 4]);
    d.ellipse(cx, y, 14, 112, c.teal);
    d.label("凸透镜", cx, 33, "center", c.teal);
    for (const side of [-1, 1]) {
      const focus = project(side * p.focal);
      d.dot(focus, y, 4.8, c.blue);
      d.label("焦点", focus, y + 21, "center", c.blue, 14);
    }
    const routeA = [objectTop, near, [project(right), afterParallel(right)]];
    const routeB = [objectTop, center, [project(right), afterCenter(right)]];
    d.clip(30, 34, 638, 271, () => {
      d.path(routeA, c.blue, 2.7); d.path(routeB, c.gold, 2.7);
      if (m.image !== null && m.image < 0) {
        d.path([near, [project(-right), afterParallel(-right)]], c.blue, 1.8, [5, 4]);
        d.path([center, [project(-right), afterCenter(-right)]], c.gold, 1.8, [5, 4]);
      }
      d.arrow([objectTop[0], y], objectTop, c.teal, 4);
      d.dot(...along(routeA, s.phase), 5, c.blue, c.surface);
      d.dot(...along(routeB, s.phase), 5, c.gold, c.surface);
      if (m.image !== null) {
        const ix = project(m.image), iy = afterCenter(m.image);
        d.arrow([ix, y], [ix, iy], c.red, 4);
      }
    });
    const visible = m.image !== null && Math.abs(m.image) < right && Math.abs(afterCenter(m.image) - y) < 126;
    const imageLabel = m.image === null ? "出射光线平行" : (visible ? (m.image < 0 ? "正立虚像" : "倒立实像") : "交点在画面之外");
    d.label("物体", Math.max(46, objectTop[0]), 321, "center", c.teal, 15);
    d.label(imageLabel, 657, 321, "right", c.red, 16);
  },

  prism(d, m, p, s) {
    const top = [350, 42], baseY = 298;
    const halfTangent = Math.tan(m.apex / 2);
    const spread = (baseY - top[1]) * halfTangent;
    const glass = [top, [top[0] - spread, baseY], [top[0] + spread, baseY]];
    const y = 155, entry = [top[0] - (y - top[1]) * halfTangent, y];
    const start = [42, y - (entry[0] - 42) * Math.tan(m.incoming)];
    d.rect(19, 16, 662, 316, "#122439", null, 12);
    d.fillPath(glass, "#28435a");
    d.path([...glass, glass[0]], "#8cafc4", 2.2);
    d.ctx.save();
    d.ctx.globalAlpha = .19;
    d.path([start, entry], "#eaf9ff", 18);
    d.ctx.restore();
    d.path([start, entry], "#f5fcff", 4);
    if (s.phase < .32) d.dot(...along([start, entry], s.phase / .32), 7, "#ffffff");
    for (const ray of m.rays) {
      const inX = Math.cos(ray.internal), inY = Math.sin(ray.internal);
      const distance = 2 * (top[0] - entry[0]) / (inX - halfTangent * inY);
      const exit = [entry[0] + distance * inX, entry[1] + distance * inY];
      const outX = Math.cos(ray.outgoing), outY = Math.sin(ray.outgoing);
      const travel = Math.min((655 - exit[0]) / outX, outY > 0 ? (305 - exit[1]) / outY : Infinity);
      const end = [exit[0] + travel * outX, exit[1] + travel * outY];
      d.ctx.save();
      d.ctx.globalAlpha = .19;
      d.path([entry, exit, end], ray.color, 13);
      d.ctx.restore();
      d.path([entry, exit, end], ray.color, 3.6);
      if (s.phase >= .32) d.dot(...along([entry, exit, end], (s.phase - .32) / .68), 4, "#ffffff", ray.color);
    }
    d.label("白光", 45, start[1] - 23, "left", "#effaff", 17);
    d.label("玻璃棱镜", 350, 268, "center", "#d0e7f2", 17);
    d.label("色带", 649, 44, "right", "#ddf1ff", 15);
    m.rays.forEach((ray, i) => d.dot(534 + i * 17, 68, 4.9, ray.color));
  },

  circuit(d, m, p, s) {
    const {c} = d;
    const left = 111, right = 590, low = 280, top = 87, mid = 177;
    const start = [324, low], end = [374, low];
    const drawLoop = (y, current, color) => {
      const route = [start, [left, low], [left, y], [right, y], [right, low], end];
      d.path(route, c.muted, 3);
      return {route, current, color};
    };
    const coils = m.series ? [drawLoop(top, m.total, c.teal)]
      : [drawLoop(top, m.first, c.teal), drawLoop(mid, m.second, c.blue)];
    const resistor = (cx, y, name, color) => {
      d.rect(cx - 52, y - 15, 104, 30, c.surface, color, 7);
      d.path(points(10, f => [cx - 41 + 82 * f, y + (f > 0 && f < 1 ? (Math.round(f * 10) % 2 ? 7 : -7) : 0)]), color, 2.4);
      d.label(name, cx, y - 28, "center", color, 15);
    };
    if (m.series) {
      resistor(242, top, "电阻一", c.teal);
      resistor(459, top, "电阻二", c.teal);
    } else {
      resistor(350, top, "电阻一", c.teal);
      resistor(350, mid, "电阻二", c.blue);
      d.dot(left, mid, 5, c.muted); d.dot(right, mid, 5, c.muted);
    }
    for (const {route, current, color} of coils) movingDots(d, route, s.time, 6, Math.min(.44, .075 + .12 * current), color);
    d.path([[324, low], [337, low]], c.muted, 3);
    d.path([[363, low], [374, low]], c.muted, 3);
    d.path([[337, low - 22], [337, low + 22]], c.ink, 3.3);
    d.path([[363, low - 12], [363, low + 12]], c.ink, 3.3);
    d.label("+", 318, 244, "center", c.red, 19);
    d.label("−", 381, 244, "center", c.blue, 19);
    d.label("电源", 350, 321, "center", c.muted);
  },

  induction(d, m, p, s) {
    const {c} = d;
    const cx = 350, y = 132, magnet = cx + s.x * 650;
    d.path([[58, y], [642, y]], c.muted, 1.5, [6, 6]);
    const loops = Math.round(4 + 6 * (p.turns - 30) / 210);
    for (let i = 0; i < loops; i++) d.ellipse(cx - 38 + i * 76 / (loops - 1), y, 17, 61, c.gold);
    d.rect(magnet - 52, y - 18, 104, 36, c.red, c.surface, 6);
    d.rect(magnet, y - 17, 51, 34, c.blue, null, 4);
    d.label("N", magnet - 25, y, "center", "#fff"); d.label("S", magnet + 26, y, "center", "#fff");
    d.label("线圈", cx, 55, "center", c.gold);
    d.label("感应电动势", cx, 237, "center", c.ink, 18);
    const needle = cx + clamp(s.emf / 7.5, -1, 1) * 202;
    d.rect(142, 263, 416, 18, c.grid, null, 8);
    d.path([[cx, 253], [cx, 293]], c.muted, 1.6);
    const markColor = s.emf < 0 ? c.blue : c.teal;
    d.path([[cx, 272], [needle, 272]], markColor, 9);
    d.dot(needle, 272, 6, markColor, c.surface);
    d.label("负向", 143, 309, "left", c.blue, 15); d.label("正向", 556, 309, "right", c.teal, 15);
  },

  "magnetic-force"(d, m, p, s) {
    const {c} = d;
    for (let y = 51; y <= 265; y += 53) {
      if (p.field > 0) for (let x = 52; x <= 403; x += 86) d.arrow([x, y], [x + 55, y], c.blue, 1.6);
    }
    const cx = 268, cy = 162, r = 113;
    const delta = [r * Math.cos(m.angle), -r * Math.sin(m.angle)];
    const start = [cx - delta[0], cy - delta[1]], end = [cx + delta[0], cy + delta[1]];
    d.path([start, end], c.surface, 15);
    d.path([start, end], c.ink, 8);
    if (p.current !== 0) {
      const route = p.current > 0 ? [start, end] : [end, start];
      movingDots(d, route, s.time, 4, .2 + Math.abs(p.current) * .13, c.gold);
    }
    d.label(p.field > 0 ? "磁场朝右" : "未施加磁场", 57, 318, "left", c.blue);
    d.label("通电导线", 433, 318, "right", c.ink);
    if (m.direction !== 0) {
      d.dot(578, 149, 41, c.surface, c.red);
      if (m.direction > 0) d.dot(578, 149, 11, c.red);
      else {
        d.path([[559, 130], [597, 168]], c.red, 4);
        d.path([[559, 168], [597, 130]], c.red, 4);
      }
    }
    d.label(m.direction === 0 ? "无磁场力" : (m.direction > 0 ? "垂直图面向外" : "垂直图面向内"),
      578, 229, "center", c.red, 17);
  },

  "charged-particle"(d, m, p, s, t) {
    const {c} = d;
    const forecast = points(140, f => m.position(f * m.duration));
    const xs = forecast.map(point => point.x), ys = forecast.map(point => point.y);
    const left = Math.min(...xs), right = Math.max(...xs), bottom = Math.min(...ys), top = Math.max(...ys);
    const scale = Math.min(521 / (right - left + .025), 216 / (top - bottom + .025));
    const map = position => [350 + scale * (position.x - (left + right) / 2),
      171 - scale * (position.y - (bottom + top) / 2)];
    d.rect(28, 34, 644, 266, c.surface, c.grid, 10);
    if (p.field !== 0) {
      for (let y = 57; y < 290; y += 36) for (let x = 54; x < 657; x += 38) {
        d.dot(x, y, 6.6, null, c.grid);
        if (p.field > 0) d.dot(x, y, 1.9, c.muted);
        else {
          d.path([[x - 2.5, y - 2.5], [x + 2.5, y + 2.5]], c.muted, 1.25);
          d.path([[x + 2.5, y - 2.5], [x - 2.5, y + 2.5]], c.muted, 1.25);
        }
      }
    }
    d.path(forecast.map(map), c.blue, 2.2, [5, 5]);
    d.path(points(110, f => map(m.position(f * t))), c.teal, 3.6);
    d.dot(...map(forecast[0]), 5, c.gold, c.surface);
    const [x, y] = map(s);
    const vx = Math.cos(s.angle), vy = -Math.sin(s.angle);
    d.clip(29, 35, 642, 264, () => {
      d.arrow([x, y], [x + vx * 45, y + vy * 45], c.blue, 2.7);
      if (m.omega !== 0) {
        const sign = Math.sign(m.omega);
        d.arrow([x, y], [x + sign * vy * 38, y - sign * vx * 38], c.red, 2.7);
      }
      d.dot(x, y, 7.5, c.teal, c.surface);
    });
    const field = p.field === 0 ? "无磁场" : p.field > 0 ? "磁场出纸面" : "磁场入纸面";
    d.label(field, 42, 320, "left", c.muted, 15);
    d.label("速度", 480, 320, "left", c.blue, 15);
    d.label("磁场力", 565, 320, "left", c.red, 15);
  },

  generator(d, m, p, s, t) {
    const {c} = d;
    const cx = 164, cy = 166;
    d.rect(43, 96, 45, 139, "#ae5360", null, 7);
    d.rect(241, 96, 45, 139, "#38668f", null, 7);
    d.label("N", 65, cy, "center", "#fff", 21);
    d.label("S", 264, cy, "center", "#fff", 21);
    d.ctx.save();
    d.ctx.globalAlpha = .6;
    for (const y of [112, 138, 166, 194, 220]) d.arrow([92, y], [236, y], c.blue, 1.7);
    d.ctx.restore();
    d.path([[cx, 51], [cx, 270]], c.muted, 2.1, [4, 5]);
    const extent = 60 * Math.sin(s.angle), tilt = 18 * Math.cos(s.angle);
    const cornerPath = (scale = 1) => {
      const w = extent * scale, k = tilt * scale, h = 48 * scale;
      return [[cx - w, cy - h - k], [cx + w, cy - h + k],
        [cx + w, cy + h + k], [cx - w, cy + h - k], [cx - w, cy - h - k]];
    };
    d.fillPath(cornerPath(), c.warm);
    d.path(cornerPath(), c.gold, 4.1);
    d.path(cornerPath(.88), c.gold, 2);
    d.path(cornerPath(.76), c.gold, 1.7);
    d.ellipse(cx, 59, 28, 9, c.teal);
    d.dot(cx + 28 * Math.cos(s.angle), 59 + 9 * Math.sin(s.angle), 5.1, c.teal, c.surface);
    d.label("旋转线圈", cx, 310, "center", c.muted);
    const bound = m.peak * 1.13;
    const map = chart(d, {x: 368, y: 66, width: 286, height: 213, xMax: m.duration, yMin: -bound, yMax: bound,
      xLabel: "时间 / s", yLabel: "感应电动势 / V"});
    d.path([map(0, 0), map(m.duration, 0)], c.muted, 1.3);
    d.path(points(160, f => map(f * m.duration, m.position(f * m.duration).emf)), c.teal, 3.2);
    d.path([map(t, 0), map(t, s.emf)], c.gold, 1.7, [4, 4]);
    d.dot(...map(t, s.emf), 7, c.gold, c.surface);
  },

  heating(d, m, p, s, t) {
    const {c} = d;
    const topWater = 243 - 130 * (p.mass - s.vapor) / 1.2;
    d.rect(73, topWater, 190, 263 - topWater, c.water);
    d.path([[73, 85], [73, 263], [263, 263], [263, 85]], c.muted, 3.2);
    d.path([[73, topWater], [263, topWater]], c.blue, 2.5);
    d.rect(93, 271, 150, 26, c.warm, c.gold, 7);
    d.label("加热器", 168, 284, "center", c.gold, 15);
    d.label("水", 168, (topWater + 263) / 2, "center", c.blue, 17);
    if (s.boiling) {
      for (let i = 0; i < 11; i++) {
        const f = (i * .21 + t * .11) % 1;
        d.dot(84 + (i * 37) % 166, 254 - f * (254 - topWater), 2 + 3 * f, c.surface, c.blue);
      }
    }
    const map = chart(d, {x: 349, y: 64, width: 305, height: 220, xMax: m.duration / 60, yMax: 110, xLabel: "时间 / min", yLabel: "水温 / °C"});
    d.path([map(0, 100), map(m.duration / 60, 100)], c.blue, 1.5, [5, 4]);
    d.path([map(0, p.temperature), map(m.boilingTime / 60, 100), map(m.duration / 60, 100)], c.gold, 3);
    d.label("沸腾平台", 646, 97, "right", c.gold, 15);
    d.dot(...map(t / 60, s.temperature), 7, c.red, c.surface);
  },

  gas(d, m, p, s) {
    const {c} = d;
    const left = 43, top = 99, width = 142 * p.volume, height = 133;
    const right = left + width, pistonMax = left + 284;
    d.rect(left, top, width, height, c.water);
    d.path([[pistonMax, top], [left, top], [left, top + height], [pistonMax, top + height]], c.muted, 2.6);
    d.rect(right - 4, top - 9, 8, height + 18, c.teal, null, 3);
    d.path([[right + 4, top + height / 2], [pistonMax + 15, top + height / 2]], c.teal, 4);
    const reflect = u => 1 - Math.abs(((u % 2) + 2) % 2 - 1);
    for (let i = 0; i < 29; i++) {
      const x = left + 6 + (width - 12) * reflect(i * .67 + s.time * (29 + i % 5 * 12) / (width - 12));
      const y = top + 6 + (height - 12) * reflect(i * .41 - s.time * (33 + i % 4 * 14) / (height - 12));
      d.dot(x, y, 3.6, c.blue);
    }
    d.label("活塞", right, top - 24, "center", c.teal);
    d.label("粒子运动示意", 177, 273, "center", c.muted, 15);
    const map = chart(d, {x: 403, y: 65, width: 244, height: 218, xMin: .5, xMax: 2, yMin: 40, yMax: 210,
      xLabel: "体积 / L", yLabel: "压强 / kPa"});
    d.path(points(90, f => {const v = .5 + f * 1.5; return map(v, m.reference / v);}), c.teal, 3.4);
    d.dot(...map(p.volume, m.pressure), 7, c.gold, c.surface);
  },

  balloon(d, m, p, s, t) {
    const {c} = d;
    const ground = 282, center = 169;
    const palette = d.ctx.createLinearGradient(0, 36, 0, ground);
    palette.addColorStop(0, c.water);
    palette.addColorStop(1, c.paper);
    d.rect(35, 29, 283, ground - 29, palette, c.grid, 10);
    d.ctx.save();
    d.ctx.globalAlpha = .7;
    for (const [x, y] of [[97, 69], [253, 104], [91, 172]]) {
      d.dot(x, y, 12, c.surface);
      d.dot(x + 13, y - 7, 16, c.surface);
      d.dot(x + 28, y, 12, c.surface);
      d.rect(x, y - 1, 28, 12, c.surface);
    }
    d.ctx.restore();
    const basketY = ground - 10 - s.height * 151 / m.maxHeight;
    const balloonY = basketY - 66;
    const size = Math.cbrt(p.volume / 1400);
    const rx = 40 * size, ry = 37 * size;
    d.path([[center - rx * .30, balloonY + ry * .91], [center - 11, basketY - 8],
      [center + 11, basketY - 8], [center + rx * .30, balloonY + ry * .91]], c.ink, 1.8);
    d.ctx.save();
    d.ctx.beginPath();
    d.ctx.ellipse(center, balloonY, rx, ry, 0, 0, 2 * Math.PI);
    d.ctx.clip();
    const envelope = d.ctx.createLinearGradient(center - rx, 0, center + rx, 0);
    envelope.addColorStop(0, "#c55349");
    envelope.addColorStop(.47, "#fd9c60");
    envelope.addColorStop(.55, "#ffbc73");
    envelope.addColorStop(1, "#b44245");
    d.ctx.fillStyle = envelope;
    d.ctx.fillRect(center - rx, balloonY - ry, 2 * rx, 2 * ry);
    for (const side of [-1, 1]) {
      d.path(points(42, f => [center + side * rx * .46 * Math.sin(Math.PI * f),
        balloonY - ry + (2 * ry) * f]), "#ffe6be", 1.9);
    }
    d.ctx.restore();
    d.ellipse(center, balloonY, rx, ry, c.red);
    d.rect(center - 14, basketY - 8, 28, 17, c.gold, c.surface, 4);
    if (Math.abs(s.speed) > .03) d.arrow([center + 69, balloonY + 15],
      [center + 69, balloonY + 15 - clamp(s.speed * 19, -48, 48)], c.teal, 3);
    d.path([[35, ground], [318, ground]], c.teal, 3);
    d.label(s.grounded ? "气球已落地" : s.speed > .03 ? "气球上升" : s.speed < -.03 ? "气球下降" : "气球刚释放",
      center, 310, "center", c.muted, 16);
    const map = chart(d, {x: 382, y: 61, width: 271, height: 218, xMax: m.duration, yMax: m.maxHeight,
      xLabel: "时间 / s", yLabel: "离地高度 / m"});
    d.path(points(95, f => map(f * m.duration, m.position(f * m.duration).height)), c.blue, 2, [5, 5]);
    d.path(points(75, f => map(f * t, m.position(f * t).height)), c.teal, 3.4);
    d.dot(...map(t, s.height), 7, c.red, c.surface);
  },

  "heat-exchange"(d, m, p, s, t) {
    const {c} = d;
    const big = 71 + 32 * p.hotMass / 2, small = 71 + 32 * p.coldMass / 2;
    d.rect(58 - (big - 71) / 2, 104, big, 103, c.warm, c.gold, 10);
    d.rect(217 - (small - 71) / 2, 104, small, 103, c.water, c.blue, 10);
    d.label("热物体", 93, 129, "center", c.gold);
    d.label(fmt(s.hot, 1) + " °C", 93, 169, "center", c.ink, 18);
    d.label("冷物体", 252, 129, "center", c.blue);
    d.label(fmt(s.cold, 1) + " °C", 252, 169, "center", c.ink, 18);
    const fraction = (s.hot - s.cold) / (p.hot - p.cold);
    if (fraction > .01) d.arrow([146, 155], [146 + 57 * Math.sqrt(fraction), 155], c.gold, 2 + 4 * fraction);
    d.label("热量从高温传向低温", 171, 250, "center", c.muted, 15);
    const map = chart(d, {x: 366, y: 62, width: 287, height: 214, xMax: m.duration, yMax: 100,
      xLabel: "时间 / s", yLabel: "温度 / °C"});
    d.path([map(0, m.equilibrium), map(m.duration, m.equilibrium)], c.muted, 1.5, [5, 5]);
    d.path(points(80, f => map(f * m.duration, m.position(f * m.duration).hot)), c.gold, 3);
    d.path(points(80, f => map(f * m.duration, m.position(f * m.duration).cold)), c.blue, 3);
    d.dot(...map(t, s.hot), 5.8, c.gold, c.surface);
    d.dot(...map(t, s.cold), 5.8, c.blue, c.surface);
  }
};

export function paintPhysicsScene(ctx, experiment, model, parameters, frame, time, dark) {
  const c = dark ? colors.dark : colors.light;
  const d = pen(ctx, c);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  d.rect(0, 0, sceneWidth, sceneHeight, c.paper);
  scenes[experiment](d, model, parameters, frame, time);
}
