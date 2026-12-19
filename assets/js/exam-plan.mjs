import {dayDistance} from "./learning-progress.mjs?v=2";
import {dateKey, reasons} from "./study-state.mjs?v=2";

export const checkinKey = "allen-study-checkins-v1";
const maxDays = 120;

export function readCheckins(days) {
  if (!Array.isArray(days) || days.length > maxDays || days.some(day =>
    typeof day !== "string" || !Number.isFinite(dayDistance(day,day)))) throw new Error("打卡记录格式有误。");
  return [...new Set(days)].sort().slice(-maxDays);
}

export function mergeCheckins(a,b) {
  return [...new Set([...a,...b])].sort().slice(-maxDays);
}

export function sprintPhase(days) {
  if (!Number.isFinite(days) || days < 0) return "routine";
  if (days === 0) return "exam";
  if (days <= 2) return "light";
  if (days <= 7) return "sprint";
  return "foundation";
}

export function makeSprint(diagnosis, {exam = "", today = dateKey(), course = "", loggedToday = 0} = {}) {
  const days = dayDistance(today,exam);
  const phase = sprintPhase(days);
  const filtered = diagnosis.filter(row => !course || row.topic.course === course);
  const due = filtered.filter(row => row.status === "due");
  const cap = phase === "exam" ? 1 : phase === "light" ? 2 : 3;
  const eligible = phase === "exam" || phase === "light" ? new Set(["due","missed","assisted"])
    : new Set(["due","missed","assisted","unseen"]);
  const tasks = filtered.filter(row => eligible.has(row.status)).sort((a,b) => {
    if (a.status !== "due" || b.status !== "due") return 0;
    return a.review.next.localeCompare(b.review.next);
  }).slice(0,Math.max(0,cap-loggedToday));
  return {phase, days, due:due.length, remaining:Math.max(0,cap-loggedToday), tasks:tasks.map(row=>({
    ref:row.ref, topic:row.topic.id, title:row.question.skill, route:(row.status === "due" ? "review/" : "variant/") + row.ref,
    why:row.review?.reason && row.review.reason !== "other" && (row.status === "due" || row.outcome === "missed")
      ? row.explanation.includes(reasons[row.review.reason]) ? row.explanation : row.explanation + " · " + reasons[row.review.reason]
      : row.explanation
  })), mock:["sprint","foundation"].includes(phase) && filtered.length >= 5};
}

export function relatedQuestions(topics, reference, question) {
  const [topic, id] = reference.split("/");
  const group = topics.get(topic);
  if (!group) return [];
  const picked = [];
  if (typeof question.variant === "string") {
    const [target, name] = question.variant.split("/");
    if (question.variant !== reference && topics.get(target)?.questions.some(row=>row.id === name)) {
      picked.push({ref:question.variant, kind:"variant"});
    }
  }
  for (const candidate of group.questions) {
    if (candidate.id === id || picked.some(item=>item.ref === topic + "/" + candidate.id)) continue;
    const terms = [...candidate.skill].filter(char => question.skill.includes(char)).length;
    picked.push({ref:topic + "/" + candidate.id, kind:"topic", title:candidate.skill, terms});
  }
  return picked.sort((a,b) => Number(b.kind === "variant") - Number(a.kind === "variant") ||
    (b.terms ?? 0) - (a.terms ?? 0)).slice(0,2);
}
