import {mountQuestionFeedback} from "./question-feedback.mjs";
import {prepareBatch} from "./catalog-audit.mjs";
import {mountCatalogReview, verifyFormulas} from "./catalog-review-ui.mjs";
import {indexQuestions} from "./adaptive-study.mjs?v=3";
import {mountQuestionImage, questionProblems} from "./catalog-content.mjs";
import {loadPracticeCatalog} from "./practice-catalog.mjs";
import {mountPracticePlot} from "./practice-plot.mjs?v=1";
import {appendMath} from "./question-math.mjs?v=3";

const root = document.querySelector("[data-catalog-editor]");
if (root) void start(root);

async function start(page) {
  const $ = selector => page.querySelector(selector);
  const form = $("[data-editor-form]");
  const status = $("[data-editor-status]");
  const preview = $("[data-editor-preview]");
  const download = $("[data-editor-export]");
  const query = form.elements.question;
  const entry = form.elements.data;
  let topics, index, validated, disposePlot;
  const check = text => {status.textContent = text;};

  try {
    topics = await loadPracticeCatalog(page.dataset.catalog);
    index = indexQuestions(topics);
  } catch {
    check("题库无法读取，请刷新后重试。");
    return;
  }
  mountCatalogReview(page, topics);
  mountQuestionFeedback(page,index);
  const known = new URLSearchParams(location.search).get("question");
  for (const [ref,{topic,question}] of index) {
    const item = document.createElement("option");
    item.value = ref;
    item.textContent = topic.title + " · " + question.skill;
    query.append(item);
  }
  if (index.has(known)) query.value = known;
  const mode = document.createElement("select");
  mode.setAttribute("aria-label", "编辑模式");
  for (const [value,label] of [["edit","修改这道题"],["add","在同一专题录入新题"]]) {
    const item = document.createElement("option");
    item.value = value;
    item.textContent = label;
    mode.append(item);
  }
  const modeLabel = document.createElement("label");
  modeLabel.className = "study-field";
  modeLabel.append(document.createTextNode("编辑模式"), mode);
  query.closest("label").after(modeLabel);

  function reset() {
    const original = index.get(query.value).question;
    const question = mode.value === "add"
      ? {id:"",skill:"",en:"",zh:"",options:["","","",""],answer:0,hint:"",solution:"",fix:""}
      : original;
    entry.value = JSON.stringify(question, null, 2);
    disposePlot?.();
    disposePlot = undefined;
    preview.replaceChildren();
    clearValidation();
  }

  function clearValidation() {
    validated = undefined;
    download.disabled = true;
    check("");
  }

  function append(tag, value) {
    const node = document.createElement(tag);
    appendMath(node, value);
    preview.append(node);
    return node;
  }

  function candidate() {
    const question = JSON.parse(entry.value);
    const errors = questionProblems(question);
    if (errors.length) throw new Error(errors.join("；"));
    const {topic, question: original} = index.get(query.value);
    if (mode.value === "edit" && question.id !== original.id) throw new Error("修改已发题目时，题目 ID 必须保持不变。");
    if (mode.value === "edit" && JSON.stringify(question) === JSON.stringify(original)) return {next:topics,question,topic};
    const result = prepareBatch(topics,{format:"allen-catalog-changes",version:1,baseVersion:page.dataset.release,
      items:[{topic:topic.id,operation:mode.value,question,note:"单题编辑"}]},page.dataset.release);
    return {next:result.topics,question,topic};
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    disposePlot?.();
    disposePlot = undefined;
    preview.replaceChildren();
    clearValidation();
    const version = entry.value;
    const selection = query.value;
    const operation = mode.value;
    try {
      const {next,question,topic} = candidate();
      await verifyFormulas([question]);
      if (question.image) {
        const url = new URL(question.image.src.slice(1), new URL(page.dataset.siteRoot, location.href));
        const result = await fetch(url, {method:"HEAD",credentials:"same-origin"});
        if (!result.ok || !result.headers.get("content-type")?.startsWith("image/")) throw new Error("题图库中找不到这张图片。请先提交图片文件。");
      }
      if (entry.value !== version || query.value !== selection || mode.value !== operation) return;
      append("h2", question.skill);
      append("p", question.en).lang = "en";
      append("p", question.zh);
      mountQuestionImage(preview, question.image, page.dataset.siteRoot);
      if (question.graph) disposePlot = mountPracticePlot(preview, question.graph, appendMath);
      for (const [i,option] of (question.options ?? []).entries()) append("p", "ABCD"[i] + " · " + option);
      append("p", "正确答案 " + (question.options ? question.options[question.answer] : String(question.answer)));
      append("p", "提示 " + question.hint);
      append("p", "解析 " + question.solution);
      append("p", "复习建议 " + question.fix);
      validated = next;
      download.disabled = false;
      check(topic.title + " · 校验通过，可下载完整题库供复核。");
    } catch (error) {
      if (entry.value === version && query.value === selection && mode.value === operation) {
        check(error instanceof SyntaxError ? "JSON 格式有误，请检查引号与逗号。" : error.message);
      }
    }
  });

  download.addEventListener("click", () => {
    if (!validated) return;
    const objectURL = URL.createObjectURL(new Blob([JSON.stringify(validated, null, 2) + "\n"], {type:"application/json"}));
    const link = document.createElement("a");
    link.href = objectURL;
    link.download = "practice-review.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(objectURL), 1000);
  });
  query.addEventListener("change", reset);
  mode.addEventListener("change", reset);
  entry.addEventListener("input", clearValidation);
  reset();
  form.hidden = false;
}
