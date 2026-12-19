const format = new Intl.NumberFormat("zh-CN", {maximumFractionDigits: 3, useGrouping: false});
const number = value => format.format(Math.abs(value) < .0005 ? 0 : value);

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function curveValue(curve, x) {
  if (curve.wave) {
    const {amplitude, period, crest, offset = 0} = curve.wave;
    return offset + amplitude * Math.cos(2 * Math.PI * (x - crest) / period);
  }
  const points = curve.points;
  if (x < points[0][0] || x > points.at(-1)[0]) return null;
  const right = points.findIndex(point => point[0] >= x);
  if (right === 0) return points[0][1];
  const [x0, y0] = points[right - 1];
  const [x1, y1] = points[right];
  return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
}

export function mountPracticePlot(host, graph, math) {
  const figure = element("figure", "practice-plot");
  const axes = element("div", "practice-plot-axes");
  axes.append(element("span", "", "横轴 " + graph.x.label), element("span", "", "纵轴 " + graph.y.label));
  const canvas = element("canvas", "practice-plot-canvas");
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", graph.caption);
  const description = element("details", "practice-disclosure practice-plot-text");
  const descriptionText = element("p");
  math(descriptionText, graph.description);
  description.append(element("summary", "", "读图文字说明"), descriptionText);
  figure.append(element("figcaption", "", graph.caption), axes, canvas);

  if (graph.curves.length > 1) {
    const legend = element("ul", "practice-plot-legend");
    legend.setAttribute("aria-label", "曲线图例");
    for (const [index, curve] of graph.curves.entries()) {
      const item = element("li", "", curve.name);
      item.dataset.series = String(index);
      legend.append(item);
    }
    figure.append(legend);
  }

  const xTicks = graph.x.ticks;
  const yTicks = graph.y.ticks;
  const xMin = xTicks[0], xMax = xTicks.at(-1);
  const yMin = yTicks[0], yMax = yTicks.at(-1);
  const probe = element("details", "practice-disclosure practice-plot-probe");
  const label = element("label", "practice-plot-slider");
  const slider = element("input");
  slider.type = "range";
  slider.min = String(xMin);
  slider.max = String(xMax);
  slider.step = String(Number(((xMax - xMin) / ((xTicks.length - 1) * 4)).toPrecision(10)));
  slider.value = String(xMin);
  label.append(element("span", "", "横坐标 " + graph.x.label), slider);
  const readout = element("output", "practice-plot-values");
  probe.append(element("summary", "", "用读数线查看坐标"), label, readout);
  figure.append(probe, description);
  host.append(figure);
  host.hidden = false;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    canvas.hidden = true;
    axes.hidden = true;
    probe.hidden = true;
    description.open = true;
    return () => {};
  }

  function paint() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width < 1 || height < 1) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const pixelsWide = Math.round(width * ratio);
    const pixelsHigh = Math.round(height * ratio);
    if (canvas.width !== pixelsWide || canvas.height !== pixelsHigh) {
      canvas.width = pixelsWide;
      canvas.height = pixelsHigh;
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const style = getComputedStyle(figure);
    const grid = style.getPropertyValue("--allen-line");
    const labels = style.getPropertyValue("--allen-muted");
    const primary = style.getPropertyValue("--practice-series-first");
    const secondary = style.getPropertyValue("--practice-series-second");
    const colors = [primary, secondary];
    const left = 37, top = 14, right = width - 19, bottom = height - 28;
    const screenX = x => left + (x - xMin) * (right - left) / (xMax - xMin);
    const screenY = y => bottom - (y - yMin) * (bottom - top) / (yMax - yMin);

    function line(x0, y0, x1, y1, color) {
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }

    ctx.lineWidth = 1;
    ctx.font = "12px system-ui, sans-serif";
    ctx.fillStyle = labels;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (const x of xTicks) {
      const px = screenX(x);
      line(px, top, px, bottom, grid);
      ctx.fillText(number(x), px, bottom + 7);
    }
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (const y of yTicks) {
      const py = screenY(y);
      line(left, py, right, py, y === 0 ? labels : grid);
      ctx.fillText(number(y), left - 7, py);
    }
    line(left, top, left, bottom, labels);

    ctx.save();
    ctx.beginPath();
    ctx.rect(left - 2, top - 2, right - left + 4, bottom - top + 4);
    ctx.clip();
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const [index, curve] of graph.curves.entries()) {
      const points = curve.points ?? Array.from({length: 181}, (_, step) => {
        const x = xMin + (xMax - xMin) * step / 180;
        return [x, curveValue(curve, x)];
      });
      ctx.strokeStyle = colors[index];
      ctx.setLineDash(index === 1 ? [6, 4] : []);
      ctx.beginPath();
      ctx.moveTo(screenX(points[0][0]), screenY(points[0][1]));
      for (const [x, y] of points.slice(1)) ctx.lineTo(screenX(x), screenY(y));
      ctx.stroke();
    }
    ctx.restore();

    if (probe.open) {
      const x = Number(slider.value);
      const px = screenX(x);
      ctx.setLineDash([4, 4]);
      line(px, top, px, bottom, labels);
      ctx.setLineDash([]);
      const coordinates = graph.curves.map((curve, index) => {
        const y = curveValue(curve, x);
        if (y === null) return curve.name + " —";
        ctx.fillStyle = colors[index];
        ctx.beginPath();
        ctx.arc(px, screenY(y), 3.7, 0, Math.PI * 2);
        ctx.fill();
        return curve.name + " " + number(y);
      });
      slider.setAttribute("aria-valuetext", number(x));
      readout.textContent = number(x) + " · " + coordinates.join(" · ");
    }
  }

  const resize = new ResizeObserver(paint);
  resize.observe(canvas);
  const theme = new MutationObserver(paint);
  theme.observe(document.documentElement, {attributes: true, attributeFilter: ["data-theme"]});
  slider.addEventListener("input", paint);
  probe.addEventListener("toggle", paint);
  paint();
  return () => {
    resize.disconnect();
    theme.disconnect();
  };
}
