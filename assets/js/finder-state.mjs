export const resourceKinds = {
  course: {filter: "course", label: "课程大纲"},
  practice: {filter: "practice", label: "专题练习"},
  revision: {filter: "revision", label: "复习卡"},
  quiz: {filter: "revision", label: "考前自测"},
  papers: {filter: "papers", label: "官方真题"},
  "math-lab": {filter: "lab", label: "数学实验"},
  "physics-lab": {filter: "lab", label: "物理实验"},
  terms: {filter: "terms", label: "词汇"},
  tools: {filter: "tools", label: "学习工具"}
};

const subjectWords = {
  math: "数学 mathematics",
  physics: "物理 physics",
  stats: "统计 统计学 statistics"
};
const bilingualTerms = [
  ["calculus", "微积分"],
  ["statistics", "统计学", "统计"],
  ["physics", "物理"],
  ["kinematics", "运动学"],
  ["vectors", "向量"],
  ["cambridge", "cie", "剑桥"],
  ["edexcel", "爱德思"]
];
const equivalents = new Map(bilingualTerms.flatMap(group => group.map(word => [word, group])));
const segmenter = typeof Intl.Segmenter === "function" ? new Intl.Segmenter("zh", {granularity: "word"}) : null;

function normalize(value) {
  return String(value ?? "").normalize("NFKC").toLowerCase()
    .replace(/([a-z0-9])(\p{Script=Han})/gu, "$1 $2")
    .replace(/(\p{Script=Han})([a-z0-9])/gu, "$1 $2")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function matches(text, word) {
  if (/^[a-z0-9]+$/.test(word)) {
    const padded = " " + text + " ";
    return padded.includes(" " + word + " ")
      || (word.length >= 4 && /^[a-z]+$/.test(word) && padded.includes(" " + word));
  }
  return text.includes(word);
}

export function prepareCatalog(catalog) {
  return Object.entries(catalog).flatMap(([group, entries]) => entries.map(entry => {
    const kind = entry.kind ?? group;
    const category = resourceKinds[kind];
    const title = normalize(entry.title);
    const context = normalize(entry.context);
    const words = normalize(entry.words);
    const details = normalize([entry.detail, category.label, subjectWords[entry.subject]].join(" "));
    return {...entry, kind, category, titleKey: title, contextKey: context, wordsKey: words, detailsKey: details};
  }));
}

export function findResources(catalog, query, filter = "") {
  const phrase = normalize(query);
  const tokens = phrase.split(" ").filter(Boolean).flatMap(word => {
    if (!segmenter || !/^\p{Script=Han}{4,}$/u.test(word)) return [word];
    return Array.from(segmenter.segment(word), item => item.segment);
  });
  const words = [...new Set(tokens)];
  return catalog.flatMap(entry => {
    if (filter && entry.category.filter !== filter) return [];
    const {titleKey, contextKey, wordsKey, detailsKey} = entry;
    let score = titleKey === phrase ? 110 : phrase && titleKey.includes(phrase) ? 50 : 0;
    if (words.length > 1 && words.every(word => (equivalents.get(word) ?? [word]).some(alias => matches(contextKey, alias)))) score += 8;
    for (const word of words) {
      const alternatives = equivalents.get(word) ?? [word];
      const matchesField = field => alternatives.some(candidate => matches(field, candidate));
      if (matches(titleKey, word)) score += 20;
      else if (matchesField(titleKey)) score += 17;
      else if (matchesField(contextKey)) score += 10;
      else if (matchesField(wordsKey)) score += 7;
      else if (matchesField(detailsKey)) score += 4;
      else return [];
    }
    return [{entry, score}];
  }).sort((a, b) => b.score - a.score).map(({entry}) => entry);
}
