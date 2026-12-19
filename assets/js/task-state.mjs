const slug = /^[a-z0-9-]{1,50}$/;
export const recentTaskKey = "allen-task-recent-v1";
export const taskProgressPrefix = "allen-task-v1:";

export function taskFragment(name, references) {
  const title = Array.from(name.trim().replace(/\s+/g, " ")).slice(0, 60).join("") || "自选练习";
  const groups = [];
  const used = new Set();
  for (const reference of references) {
    const [topic, question, extra] = reference.split("/");
    if (extra !== undefined || !topic || !question || !slug.test(topic) || !slug.test(question)
      || used.has(reference)) return null;
    used.add(reference);
    const previous = groups.at(-1);
    if (previous?.topic === topic) previous.questions.push(question);
    else groups.push({topic, questions: [question]});
  }
  if (!groups.length) return null;
  const selection = groups.map(group => group.topic + ":" + group.questions.join(",")).join(";");
  return "#task/" + encodeURIComponent(title) + "/" + encodeURIComponent(selection);
}

export function readTask(encodedTitle, selection, topics) {
  if (!encodedTitle || !selection) return null;
  let title;
  let decodedSelection;
  try {
    title = decodeURIComponent(encodedTitle);
    decodedSelection = decodeURIComponent(selection);
  }
  catch { return null; }

  const references = [];
  const questions = [];
  for (const group of decodedSelection.split(";")) {
    const [topicId, ids, extra] = group.split(":");
    const topic = topics.get(topicId);
    if (!topic || !ids || extra !== undefined) return null;
    for (const id of ids.split(",")) {
      const question = topic.questions.find(item => item.id === id);
      if (!question) return null;
      references.push(topicId + "/" + id);
      questions.push({...question, id: topicId + "--" + id, origin: {topic, question}});
    }
  }
  const route = taskFragment(title, references);
  if (!route) return null;
  return {
    title: decodeURIComponent(route.split("/")[1]),
    taskRoute: route,
    course: "学习任务 · " + questions.length + " 题",
    questions
  };
}

export function taskReport(topic, progress, url) {
  const lines = [
    "Allen 智学 · " + topic.title,
    "已作答 " + progress.attempted + " / " + topic.questions.length + " 题",
    "答对 " + progress.correct + " 题，独立答对 " + progress.independent + " 题"
  ];
  if (progress.review.length) {
    lines.push("", "待巩固（答错、跳过或使用提示）");
    for (const question of progress.review) lines.push("• " + question.origin.topic.title + " · " + question.skill);
  }
  lines.push("", "任务链接 " + url);
  return lines.join("\n");
}

export async function copyTaskText(text) {
  try {
    if (!navigator.clipboard?.writeText) return false;
    await navigator.clipboard.writeText(text);
    return true;
  } catch { return false; }
}
