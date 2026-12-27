import {labNumber} from "./data-lab-state.mjs?v=1";

function axis(values, intervals) {
  const scale = Math.max(...values.map(Math.abs)) || 1;
  const scaled = values.map(value => value / scale);
  let low = Math.min(...scaled), high = Math.max(...scaled);
  const pad = (high - low) * .1 || .15;
  low -= pad;
  high += pad;
  const raw = (high - low) / intervals;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].find(n => n * power >= raw) * power;
  const start = Math.floor(low / step) * step;
  const end = Math.ceil(high / step) * step;
  const ticks = Array.from({length: Math.round((end - start) / step) + 1}, (_, index) => {
    const value = start + index * step;
    return Math.abs(value) < step / 1000 ? 0 : value;
  });
  return {scale, start, end, ticks};
}

export function drawLabPlot(canvas, points, fit, mode, highlighted) {
  const width = canvas.clientWidth, height = canvas.clientHeight;
  const context = canvas.getContext("2d");
  if (!context || width < 80 || height < 80) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  context.setTransform(dpr, 0, 0, dpr, 0, 0);

  const rows = mode === "residual" ? points.map(point => ({
    ...point, y: point.y - fit.predict(point.x)
  })).filter(point => Number.isFinite(point.y)) : points;
  if (!rows.length) return;

  const style = getComputedStyle(canvas);
  const grid = style.getPropertyValue("--allen-line");
  const ink = style.getPropertyValue("--allen-muted");
  const primary = style.getPropertyValue("--lab-data-point");
  const excluded = style.getPropertyValue("--lab-data-excluded");
  const lineColor = style.getPropertyValue("--lab-data-fit");
  const left = width < 360 ? 50 : 65;
  const right = width - 14, top = 13, bottom = height - 29;
  const yValues = rows.map(row => row.y);
  if (mode === "residual") yValues.push(0);
  else if (fit.predict) {
    const ends = [fit.predict(fit.from), fit.predict(fit.to)].filter(Number.isFinite);
    yValues.push(...ends);
  }
  const xAxis = axis(rows.map(row => row.x), Math.max(2, Math.min(6, Math.floor((right - left) / 63))));
  const yAxis = axis(yValues, 5);
  const px = x => left + (x / xAxis.scale - xAxis.start) / (xAxis.end - xAxis.start) * (right - left);
  const py = y => bottom - (y / yAxis.scale - yAxis.start) / (yAxis.end - yAxis.start) * (bottom - top);

  function segment(x0, y0, x1, y1, color, lineWidth = 1) {
    context.strokeStyle = color;
    context.lineWidth = lineWidth;
    context.beginPath();
    context.moveTo(x0, y0);
    context.lineTo(x1, y1);
    context.stroke();
  }

  context.font = "11px system-ui, sans-serif";
  context.fillStyle = ink;
  context.textAlign = "center";
  context.textBaseline = "top";
  for (const pos of xAxis.ticks) {
    const value = pos * xAxis.scale;
    if (!Number.isFinite(value)) continue;
    const x = px(value);
    segment(x, top, x, bottom, grid);
    context.fillText(labNumber(value, 3), x, bottom + 7, 60);
  }
  context.textAlign = "right";
  context.textBaseline = "middle";
  for (const pos of yAxis.ticks) {
    const value = pos * yAxis.scale;
    if (!Number.isFinite(value)) continue;
    const y = py(value);
    segment(left, y, right, y, grid);
    context.fillText(labNumber(value, 3), left - 6, y, left - 8);
  }
  segment(left, top, left, bottom, ink);
  segment(left, bottom, right, bottom, ink);

  context.save();
  context.beginPath();
  context.rect(left, top, right - left, bottom - top);
  context.clip();
  if (mode === "residual") {
    context.setLineDash([5, 4]);
    segment(left, py(0), right, py(0), lineColor, 1.7);
    context.setLineDash([]);
  } else if (fit.predict) {
    const y0 = fit.predict(fit.from), y1 = fit.predict(fit.to);
    if (Number.isFinite(y0) && Number.isFinite(y1)) {
      segment(px(fit.from), py(y0), px(fit.to), py(y1), lineColor, 2.1);
    }
  }

  for (const point of rows) {
    const x = px(point.x), y = py(point.y);
    const selected = point.index === highlighted;
    const radius = selected ? 6 : 4;
    context.beginPath();
    context.arc(x, y, radius, 0, 2 * Math.PI);
    if (point.use) {
      context.fillStyle = primary;
      context.fill();
    }
    if (!point.use || selected) {
      context.lineWidth = selected ? 2.1 : 1.5;
      context.strokeStyle = selected ? lineColor : excluded;
      context.stroke();
    }
  }
  context.restore();
}
