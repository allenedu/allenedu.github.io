import {clamp, formatNumber as fmt} from "./physics-studio-models.mjs?v=1";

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
