import {reasons, subjects} from "./study-state.mjs?v=2";

export const paperBookKey = "allen-paper-review-v1";
export const maxPapers = 24;
export const maxQuestions = 50;
export const unclassified = "待归因";

const identifier = /^[a-z0-9-]{1,32}$/;
const isId = value => typeof value === "string" && identifier.test(value);
const cleanText = (value, length) => typeof value === "string" ? value.slice(0, length) : "";

export function readPaperBook(value) {
  const papers = [];
  const paperIds = new Set(["example"]);
  for (const paper of (Array.isArray(value?.papers) ? value.papers : []).slice(0, maxPapers)) {
    if (!isId(paper?.id) || paperIds.has(paper.id) || !Array.isArray(paper.rows)) continue;
    paperIds.add(paper.id);
    const rows = [];
    const rowIds = new Set();
    for (const row of paper.rows.slice(0, maxQuestions)) {
      if (!isId(row?.id) || rowIds.has(row.id)) continue;
      rowIds.add(row.id);
      rows.push({id: row.id, label: cleanText(row.label, 16), max: cleanText(row.max, 12),
        earned: cleanText(row.earned, 12), reason: Object.hasOwn(reasons, row.reason) ? row.reason : "",
        note: cleanText(row.note, 240)});
    }
    papers.push({id: paper.id, title: cleanText(paper.title, 80),
      subject: Object.hasOwn(subjects, paper.subject) ? paper.subject : "other", rows});
  }
  return {active: paperIds.has(value?.active) ? value.active : "example", papers};
}

export const blankPaperRow = (id, label) => ({id, label, max: "", earned: "", reason: "", note: ""});
export const paperTitle = sheet => sheet.title.trim() || "未命名试卷";
export const rowTitle = (row, index) => row.label.trim() || String(index + 1);
export const pointsText = cents => String(cents / 100);
export const reasonText = reason => reasons[reason] ?? unclassified;

function readPoints(value) {
  const normalized = value.trim().normalize("NFKC");
  if (!normalized) return null;
  if (!/^(?:\d{1,4}(?:\.\d{0,2})?|\.\d{1,2})$/.test(normalized)) return NaN;
  const number = Number(normalized);
  return number <= 1000 ? Math.round(number * 100) : NaN;
}

export function scorePaper(sheet) {
  const rows = sheet.rows.map((row, index) => {
    const max = readPoints(row.max), earned = readPoints(row.earned);
    const wrongMax = (max !== null && !(max > 0)) || (max === null && earned !== null);
    const wrongEarned = earned !== null && (!Number.isFinite(earned) || (max > 0 && earned > max));
    const graded = max > 0 && earned !== null && !wrongEarned;
    return {row, index, max, earned, wrongMax, wrongEarned, graded, lost: graded ? max - earned : 0};
  });
  const marked = rows.filter(row => row.graded);
  const losses = marked.filter(row => row.lost > 0).sort((a, b) => b.lost - a.lost || a.index - b.index);
  const byReason = new Map();
  for (const item of losses) {
    const reason = item.row.reason;
    byReason.set(reason, (byReason.get(reason) ?? 0) + item.lost);
  }
  const reasonsByLoss = [...byReason].sort((a, b) => b[1] - a[1]);
  const earned = marked.reduce((sum, item) => sum + item.earned, 0);
  const possible = marked.reduce((sum, item) => sum + item.max, 0);
  return {rows, marked: marked.length, earned, possible, lost: possible - earned, losses, reasonsByLoss};
}

export function paperReport(sheet, score) {
  const lines = [paperTitle(sheet) + "｜真题复盘", "科目 " + subjects[sheet.subject],
    "已批 " + score.marked + " / " + score.rows.length + " 题，得分 " + pointsText(score.earned)
    + " / " + pointsText(score.possible) + "，失分 " + pointsText(score.lost) + " 分。"];
  if (score.losses.length) {
    lines.push("", "失分分布", ...score.reasonsByLoss.map(([reason, loss]) => reasonText(reason) + " · " + pointsText(loss) + " 分"));
    lines.push("", "复做清单", ...score.losses.map(({row, index, earned, max}) => "第 " + rowTitle(row, index)
      + " 题 · " + pointsText(earned) + " / " + pointsText(max) + " · " + reasonText(row.reason)
      + (row.note.trim() ? "\n  下次做法 " + row.note.trim() : "")));
  }
  return lines.join("\n");
}

export const paperMistakeId = (sheet, row) => "paper-" + sheet.id + "--" + row.id;
