const labels = {course: "课程章节", practice: "专题与题目", papers: "真题资料",
  words: "词汇主题", lab: "交互实验", tool: "学习工具"};
const normalize = value => value.normalize("NFKC").toLowerCase().trim();
const compact = value => value.replace(/[\s\p{P}\p{S}]/gu, "");

const root = document.querySelector("[data-site-search]");
if (root) {
  const form = root.querySelector("[data-search-form]");
  const {q, kind} = form.elements;
  const results = root.querySelector("[data-search-results]");
  const status = root.querySelector("[data-search-status]");
  const more = root.querySelector("[data-search-more]");
  const index = Array.from(root.querySelector("[data-search-index]").content.querySelectorAll("[data-kind]"), row => {
    const title = normalize(row.dataset.title);
    const text = normalize([row.dataset.title, row.dataset.body, row.dataset.keywords ?? ""].join(" "));
    return {...row.dataset, titleKey: title, text, compact: compact(text)};
  });
  let limit = 24;

  function render(updateUrl) {
    const query = normalize(q.value);
    const words = query.split(/\s+/).filter(Boolean);
    const squeezed = compact(query);
    if (updateUrl) {
      const url = new URL(location.href);
      if (query) url.searchParams.set("q", q.value.trim());
      else url.searchParams.delete("q");
      if (kind.value) url.searchParams.set("kind", kind.value);
      else url.searchParams.delete("kind");
      history.replaceState(history.state, "", url);
    }

    const hits = index.filter(item => (!kind.value || item.kind === kind.value)
      && (words.every(word => item.text.includes(word)) || (squeezed && item.compact.includes(squeezed))));
    if (query) hits.sort((a, b) => Number(b.titleKey.includes(query)) - Number(a.titleKey.includes(query)));
    const shown = query || kind.value ? hits.slice(0, limit) : [];
    status.textContent = shown.length ? "显示 " + shown.length + " / " + hits.length + " 条结果"
      : query || kind.value ? "没有匹配结果。试试更短的关键词。"
        : "输入关键词，或选择范围浏览。";
    more.hidden = !shown.length || shown.length === hits.length;
    results.replaceChildren(...shown.map(row => {
      const article = document.createElement("article");
      article.className = "study-surface hub-result";
      const type = document.createElement("p");
      type.className = "practice-course";
      type.textContent = labels[row.kind];
      const title = document.createElement("h2");
      const anchor = document.createElement("a");
      anchor.className = "allen-text-link";
      anchor.href = row.href;
      anchor.textContent = row.title;
      title.append(anchor);
      const description = document.createElement("p");
      description.textContent = row.body;
      article.append(type, title, description);
      return article;
    }));
  }

  function refresh() {limit = 24; render(true);}
  function restore() {
    const query = new URLSearchParams(location.search);
    q.value = (query.get("q") ?? "").slice(0, 120);
    kind.value = Object.hasOwn(labels, query.get("kind")) ? query.get("kind") : "";
    limit = 24;
    render(false);
  }
  q.addEventListener("input", refresh);
  kind.addEventListener("change", refresh);
  form.addEventListener("submit", event => {event.preventDefault(); refresh();});
  more.addEventListener("click", () => {limit += 24; render(false);});
  window.addEventListener("popstate", restore);
  restore();
}
