import {access, readFile} from "node:fs/promises";
import {join} from "node:path";
import {paperProblems, practiceProblems} from "../assets/js/catalog-content.mjs";
import {duplicateQuestions} from "../assets/js/catalog-audit.mjs";

const site = process.argv[2] ?? "_site";
const read = name => readFile(join(site, "assets/data", name), "utf8").then(JSON.parse);
const [topics, papers] = await Promise.all([read("practice.json"), read("exam-papers.json")]);
const issues = [...practiceProblems(topics), ...paperProblems(papers)];
if (!issues.length) {
  for (const {ref,other,conflict} of duplicateQuestions(topics)) {
    issues.push(ref+" 与 "+other+(conflict ? " 题面重复且答案冲突" : " 题面重复"));
  }
  const xml = await readFile(join(site,"sitemap.xml"),"utf8");
  for (const route of ["updates","study","practice","mock"]) {
    const html = await readFile(join(site,route,"index.html"),"utf8");
    if (!xml.includes("allenedu.github.io/"+route+"/") || !html.includes('rel="canonical"')) {
      issues.push(route+" 缺少站点地图记录或 canonical");
    }
  }
  for (const route of ["classroom","catalog-editor"]) {
    const html = await readFile(join(site,route,"index.html"),"utf8");
    if (xml.includes("allenedu.github.io/"+route+"/") || !html.includes('content="noindex,follow"')) {
      issues.push(route+" 的索引设置不正确");
    }
  }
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
