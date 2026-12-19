import {examTopics, topicDiagnosis} from "./adaptive-study.mjs?v=3";

export function studyPath(diagnosis, topics, follow, mockURL, course = "") {
  const entries = topicDiagnosis(diagnosis, examTopics(topics, "", course));
  return entries.map(entry => {
    const {topic, seen, total, independent, due, wrong, assisted, reasons, path} = entry;
    const mock = new URL(mockURL);
    mock.searchParams.set("course", topic.course);
    mock.searchParams.set("mode", "exam");
    return {title: topic.title, course: topic.course, seen, total, independent, due, wrong, assisted, reasons,
      steps: path.map(row => ({label: row.question.skill, explanation: row.explanation,
        href: follow((row.status === "due" ? "review/" : "variant/") + row.ref)})), mock: mock.href};
  });
}
