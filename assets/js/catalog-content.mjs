const key = /^[a-z0-9-]{1,50}$/;
const imagePath = /^\/images\/questions\/(?:[a-z0-9][a-z0-9-]{0,63}\/)*[a-z0-9][a-z0-9-]{0,63}\.(?:png|jpg|jpeg|webp|avif)$/;
const officialHosts = {
  "College Board": ["apcentral.collegeboard.org"],
  "Cambridge International": ["www.cambridgeinternational.org"],
  "Pearson Edexcel": ["qualifications.pearson.com"]
};
const text = (value, max) => typeof value === "string" && value.trim() && value.length <= max;
const object = value => value !== null && typeof value === "object" && !Array.isArray(value);

export function questionProblems(question) {
  if (!object(question)) return ["题目格式错误"];
  const errors = [];
  if (typeof question.id !== "string" || !key.test(question.id)) errors.push("题目 ID 无效");
  for (const [field,limit] of Object.entries({skill:120,en:2200,zh:2200,hint:1600,solution:3600,fix:1000})) {
    if (!text(question[field], limit)) errors.push(field + " 缺失或超出长度");
    else if ((question[field].match(/(?<!\\)\$/g)?.length ?? 0) % 2) errors.push(field + " 的公式定界符不成对");
  }
  if (question.options !== undefined) {
    if (!Array.isArray(question.options) || question.options.length < 2 || question.options.length > 4 ||
      question.options.some(option => !text(option, 500) || (option.match(/(?<!\\)\$/g)?.length ?? 0) % 2) ||
      new Set(question.options.map(option => typeof option === "string" ? option.trim() : option)).size !== question.options.length ||
      !Number.isInteger(question.answer) || question.answer < 0 || question.answer >= question.options.length) {
      errors.push("选项或正确答案无效");
    }
  } else if (!Number.isFinite(question.answer) ||
    question.tolerance !== undefined && (!Number.isFinite(question.tolerance) || question.tolerance < 0)) {
    errors.push("数值答案或容差无效");
  }
  if (question.image !== undefined &&
    (!object(question.image) || typeof question.image.src !== "string" || !imagePath.test(question.image.src) ||
      !text(question.image.alt, 300) || ![question.image.width,question.image.height].every(n =>
        Number.isInteger(n) && n >= 1 && n <= 3000))) errors.push("图片需为题库目录中的本地文件，包含替代文本和宽高");
  if (question.graph !== undefined && !validGraph(question.graph)) errors.push("坐标轴、曲线或读图说明有误");
  return errors;
}

function increasingTicks(ticks) {
  return Array.isArray(ticks) && ticks.length >= 2 && ticks.length <= 21 &&
    ticks.every((number,i) => Number.isFinite(number) && (i === 0 || number > ticks[i - 1]));
}

function validCurve(curve) {
  if (!object(curve) || !text(curve.name, 200)) return false;
  if (curve.wave) {
    const {amplitude,period,crest,offset = 0} = curve.wave;
    return [amplitude,period,crest,offset].every(Number.isFinite) && period > 0;
  }
  const points = curve.points;
  return Array.isArray(points) && points.length >= 2 && points.length <= 60 &&
    points.every((point,i) => Array.isArray(point) && point.length === 2 && point.every(Number.isFinite) &&
      (i === 0 || Array.isArray(points[i - 1]) && point[0] > points[i - 1][0]));
}

function validGraph(graph) {
  return object(graph) && text(graph.caption, 240) && text(graph.description, 2000) &&
    [graph.x, graph.y].every(axis => object(axis) && text(axis.label, 120) && increasingTicks(axis.ticks)) &&
    Array.isArray(graph.curves) && graph.curves.length >= 1 && graph.curves.length <= 6 && graph.curves.every(validCurve);
}

export function practiceProblems(topics) {
  if (!Array.isArray(topics) || !topics.length) return ["题库为空或格式无效"];
  const issues = [];
  const topicsSeen = new Set();
  const refs = new Set();
  const links = [];
  for (const topic of topics) {
    if (!object(topic) || typeof topic.id !== "string" || !key.test(topic.id) || !text(topic.course, 120) ||
      !text(topic.title, 120) || !["math","physics","stats"].includes(topic.subject) || !Array.isArray(topic.questions) ||
      !topic.questions.length || topicsSeen.has(topic.id)) {
      issues.push("专题 ID 重复，或缺少课程、学科及题目：" + (topic?.id ?? "未知"));
      continue;
    }
    topicsSeen.add(topic.id);
    for (const question of topic.questions) {
      const ref = topic.id + "/" + (question?.id ?? "未知");
      for (const problem of questionProblems(question)) issues.push(ref + " " + problem);
      if (refs.has(ref)) issues.push(ref + " 题号重复");
      refs.add(ref);
      if (question?.variant) links.push([ref,question.variant]);
    }
  }
  for (const [ref,target] of links) {
    if (ref === target || !refs.has(target)) issues.push(ref + " 的变式指向无效");
  }
  return issues;
}

export function paperProblems(papers) {
  if (!Array.isArray(papers) || !papers.length) return ["真题目录为空或格式无效"];
  const issues = [];
  const entries = new Set();
  for (const paper of papers) {
    const label = [paper?.title,paper?.year,paper?.series,paper?.component].join(" / ");
    const hosts = Object.hasOwn(officialHosts, paper?.provider) ? officialHosts[paper.provider] : [];
    if (!object(paper) || !text(paper.title, 140) || !Number.isInteger(paper.year) || paper.year < 1990 || paper.year > 2100 ||
      !text(paper.series, 20) || !text(paper.component, 50) || !["alevel","ap"].includes(paper.system) ||
      !["math","physics","stats"].includes(paper.subject) || !hosts.length || entries.has(label)) {
      issues.push(label + " 的目录数据重复或缺失");
    }
    entries.add(label);
    for (const field of ["paper","mark_scheme","source"]) {
      try {
        const url = new URL(paper[field]);
        if (url.protocol !== "https:" || !hosts.includes(url.hostname) || url.username || url.password ||
          (field !== "source" && !/\.pdf$/i.test(url.pathname))) issues.push(label + " 的 " + field + " 应为考试局 HTTPS 链接");
      } catch {issues.push(label + " 缺少有效的 " + field + " 链接");}
    }
    if (paper?.paper && paper.paper === paper.mark_scheme) issues.push(label + " 的试卷与评分标准链接相同");
  }
  return issues;
}

export function mountQuestionImage(host, image, siteRoot) {
  if (!image || !imagePath.test(image.src)) return;
  const root = new URL(siteRoot, location.href);
  const figure = document.createElement("figure");
  figure.className = "practice-figure";
  const picture = document.createElement("img");
  picture.src = new URL(image.src.slice(1), root).href;
  picture.alt = image.alt;
  picture.width = image.width;
  picture.height = image.height;
  picture.loading = "lazy";
  picture.decoding = "async";
  figure.append(picture);
  host.append(figure);
}

export function questionMathSegments(value) {
  const parts = value.split(/(?<!\\)\$/);
  return parts.map((part, i) => {
    if (i % 2 && i === parts.length - 1) return {text: "$" + part.replaceAll("\\$", "$"), math: false};
    return {text: part.replaceAll("\\$", "$"), math: i % 2 === 1 && part.length > 0};
  });
}
