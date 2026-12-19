import {access, readFile} from "node:fs/promises";
import {join} from "node:path";
import {paperProblems, practiceProblems} from "../assets/js/catalog-content.mjs";

const site = process.argv[2] ?? "_site";
const read = name => readFile(join(site, "assets/data", name), "utf8").then(JSON.parse);
const [topics, papers] = await Promise.all([read("practice.json"), read("exam-papers.json")]);
const issues = [...practiceProblems(topics), ...paperProblems(papers)];
if (!issues.length) {
  for (const topic of topics) {
    for (const question of topic.questions) {
      if (question.image) {
        try {await access(join(site, question.image.src.slice(1)));}
        catch {issues.push(topic.id + "/" + question.id + " 图片文件不存在");}
      }
    }
  }
}
if (issues.length) {
  for (const issue of issues) console.error(issue);
  process.exitCode = 1;
} else {
  console.log(topics.length + " 个专题，" + topics.reduce((n,topic) => n + topic.questions.length,0)
    + " 道题，" + papers.length + " 组官方真题验证通过。");
}
