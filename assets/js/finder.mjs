import {findResources, prepareCatalog} from "./finder-state.mjs?v=1";

const root = document.querySelector("[data-finder]");
const form = root.querySelector("form");
const input = form.elements.q;
const controls = root.querySelector("[data-finder-controls]");
const filters = [...controls.querySelectorAll("button[data-kind]")];
const results = root.querySelector("[data-finder-results]");
const list = root.querySelector("[data-finder-list]");
const status = root.querySelector("[data-finder-status]");
const more = root.querySelector("[data-finder-more]");
const browse = root.querySelector("[data-finder-browse]");
const pageSize = 16;
let catalog;
let filter = "";
let matches = [];
let shown = 0;
let typing;

function text(tag, className, copy) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = copy;
  return node;
}

function makeResult(entry) {
  const item = document.createElement("li");
  const link = document.createElement("a");
  link.className = "finder-result";
  link.href = entry.href;
  link.append(text("span", "finder-result-kind", entry.category.label),
    text("strong", "finder-result-title", entry.title));
  const meta = [entry.context, entry.detail].filter(Boolean).join(" · ");
  if (meta) link.append(text("span", "finder-result-detail", meta));
  item.append(link);
  return item;
}

function appendResults(focus = false) {
  const items = matches.slice(shown, shown + pageSize).map(makeResult);
  list.append(...items);
  shown += items.length;
  more.hidden = shown === matches.length;
  if (focus) items[0]?.querySelector("a").focus();
  status.textContent = matches.length
    ? "找到 " + matches.length + " 条结果" + (shown < matches.length ? " · 已显示 " + shown + " 条" : "")
    : "没有匹配的资源。试试更短的关键词，或切换资源类型。";
}

function updateAddress() {
  const url = new URL(location.href);
  const query = input.value.trim();
  if (query) url.searchParams.set("q", query);
  else url.searchParams.delete("q");
  if (filter) url.searchParams.set("type", filter);
  else url.searchParams.delete("type");
  history.replaceState(history.state, "", url);
}

function render(syncAddress = true) {
  if (!catalog) return;
  const query = input.value.trim();
  if (syncAddress) updateAddress();
  for (const button of filters) button.setAttribute("aria-pressed", String(button.dataset.kind === filter));
  const searching = Boolean(query || filter);
  results.hidden = !searching;
  list.replaceChildren();
  shown = 0;
  matches = searching ? findResources(catalog, query, filter) : [];
  browse.hidden = matches.length > 0;
  if (searching) appendResults();
}

function restore() {
  const params = new URLSearchParams(location.search);
  input.value = (params.get("q") ?? "").slice(0, input.maxLength);
  filter = filters.find(button => button.dataset.kind === params.get("type"))?.dataset.kind ?? "";
  render(false);
}
restore();
results.hidden = false;
status.textContent = "正在准备本站资源…";

form.addEventListener("submit", event => {
  if (!catalog) return;
  event.preventDefault();
  clearTimeout(typing);
  render();
});

input.addEventListener("input", () => {
  clearTimeout(typing);
  typing = window.setTimeout(render, 150);
});

for (const button of filters) {
  button.addEventListener("click", () => {
    clearTimeout(typing);
    filter = button.dataset.kind;
    render();
  });
}
more.addEventListener("click", () => appendResults(true));
window.addEventListener("popstate", restore);

try {
  const response = await fetch(root.dataset.index, {cache: "no-cache"});
  if (!response.ok) throw new Error("Cannot load the site catalog");
  catalog = prepareCatalog(await response.json());
  controls.hidden = false;
  render();
} catch {
  controls.hidden = true;
  status.textContent = "暂时无法加载搜索。可以从下方分类进入。";
}
