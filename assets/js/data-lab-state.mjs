import {numberValue} from "./practice-state.mjs?v=2";

export const labRowLimit = 200;
export const labKey = id => "allen-data-lab-v1-" + id;

export function labSheet(preset, stored) {
  const defaults = preset.points.length ? preset.points : [["", ""], ["", ""], ["", ""]];
  const rows = Array.isArray(stored?.rows) ? stored.rows.slice(0, labRowLimit).map(item => ({
    x: typeof item?.x === "string" ? item.x.slice(0, 64) : "",
    y: typeof item?.y === "string" ? item.y.slice(0, 64) : "",
    use: item?.use !== false
  })) : defaults.map(([x, y]) => ({x: String(x), y: String(y), use: true}));
  return {
    rows,
    transform: ["plain", "square"].includes(stored?.transform) ? stored.transform : preset.transform
  };
}

export function pastePairs(raw) {
  const rows = [];
  let first = true;
  for (const [index, line] of raw.replace(/^\uFEFF/, "").split(/\r\n|\n|\r/).entries()) {
    const content = line.trim();
    if (!content) continue;
    const cells = (content.includes("\t") ? content.split("\t")
      : /[,，]/.test(content) ? content.split(/[,，]/) : content.split(/\s+/))
      .map(cell => cell.trim().replace(/^"([^"]*)"$/, "$1"));
    const isHeader = first && cells.length === 2
      && cells.every(cell => /^\p{L}/u.test(cell) && !/^(?:NaN|Infinity|null)$/i.test(cell));
    first = false;
    if (isHeader) continue;
    if (cells.length !== 2 || cells.some(cell => cell.length > 64 || !Number.isFinite(numberValue(cell)))) {
      return {error: "第 " + (index + 1) + " 行需要恰好两个有效数值，请检查分隔符和数值。"};
    }
    if (rows.length === labRowLimit) return {error: "每张表最多 " + labRowLimit + " 组数据。"};
    rows.push({x: cells[0], y: cells[1], use: true});
  }
  return rows.length ? {rows} : {error: "请粘贴至少一组数值。"};
}

export function labPoints(rows, transform) {
  const points = [];
  const invalid = [];
  for (const [index, row] of rows.entries()) {
    if (!row.x.trim() && !row.y.trim()) continue;
    const x = numberValue(row.x);
    const rawY = numberValue(row.y);
    const y = transform === "square" ? rawY ** 2 : rawY;
    if (!Number.isFinite(x) || !Number.isFinite(y)) invalid.push(index + 1);
    else points.push({x, y, rawY, use: row.use, index});
  }
  return {points, invalid};
}

export function fitLine(points) {
  const sample = points.filter(point => point.use);
  const n = sample.length;
  if (n < 2) return {n, error: "勾选至少两组有效数据，就能计算拟合直线。"};
  const first = sample[0];
  // Centering before rescaling preserves small changes around a large baseline.
  const xScale = Math.max(...sample.map(({x}) => Math.abs(x - first.x)));
  const yScale = Math.max(...sample.map(({y}) => Math.abs(y - first.y))) || 1;
  if (xScale === 0) return {n, error: "横坐标都相同。请加入至少两个不同的横坐标。"};
  const unsupported = {n, error: "数值跨度过大，请先换用合适的计量单位。"};
  if (!Number.isFinite(xScale) || !Number.isFinite(yScale)) return unsupported;

  const shifted = sample.map(point => [(point.x - first.x) / xScale, (point.y - first.y) / yScale]);
  const meanX = shifted.reduce((sum, [x]) => sum + x, 0) / n;
  const meanY = shifted.reduce((sum, [, y]) => sum + y, 0) / n;
  let sxx = 0, sxy = 0, syy = 0;
  for (const [x, y] of shifted) {
    const dx = x - meanX;
    const dy = y - meanY;
    sxx += dx * dx;
    sxy += dx * dy;
    syy += dy * dy;
  }
  if (!sxx) return unsupported;
  const scaledSlope = sxy / sxx;
  const slope = (scaledSlope * yScale) / xScale;
  const predict = x => first.y + yScale * (meanY + scaledSlope * ((x - first.x) / xScale - meanX));
  const intercept = predict(0);
  if (!Number.isFinite(slope) || !Number.isFinite(intercept)) return unsupported;
  const r = syy ? Math.max(-1, Math.min(1, sxy / Math.sqrt(sxx * syy))) : null;
  return {
    n, slope, intercept, r, predict,
    from: Math.min(...sample.map(point => point.x)),
    to: Math.max(...sample.map(point => point.x))
  };
}

export function processedCSV(points, fit) {
  const rows = ["x,y_original,y_plotted,used_in_fit,fitted_y,residual"];
  for (const point of points) {
    const predicted = fit.predict?.(point.x);
    const residual = point.y - predicted;
    const result = [predicted, residual].map(value => Number.isFinite(value) ? value : "");
    rows.push([point.x, point.rawY, point.y, Number(point.use), ...result].join(","));
  }
  return rows.join("\r\n") + "\r\n";
}

export function labNumber(value, digits = 4) {
  if (!Number.isFinite(value)) return "—";
  if (value === 0) return "0";
  const magnitude = Math.abs(value);
  return magnitude >= 1e5 || magnitude < 1e-3
    ? Number(value.toPrecision(digits)).toExponential()
    : String(Number(value.toPrecision(digits)));
}
