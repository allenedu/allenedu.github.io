import {copyTaskText, recentTaskKey, taskFragment} from "./task-state.mjs?v=1";
import {dateKey, isDue, readReviews, reviewStorageKey} from "./study-state.mjs?v=2";

const root = document.querySelector("[data-task-page]");
if (root) {
  const $ = selector => root.querySelector(selector);
  const form = $("[data-task-form]");
  const name = form.elements.namedItem("title");
  const groups = [...form.querySelectorAll(".task-group")].map(group => ({
    count: group.querySelector("[data-task-topic-count]"),
    choices: [...group.querySelectorAll('input[name="question"]')]
  }));
  const generate = $("[data-task-generate]");
  const share = $("[data-task-share]");
  const field = $("[data-task-link]");
  const status = $("[data-task-status]");
  const review = $("[data-task-review]");
  const resume = $("[data-task-resume]");
  const practice = new URL(root.dataset.practiceUrl, location.href);

  function address(fragment) {
    const url = new URL(practice);
    url.hash = fragment;
    return url.href;
  }

  function showLink(url, count) {
    field.value = url;
    $("[data-task-open]").href = url;
    status.textContent = "已生成含 " + count + " 道题的任务。";
    share.hidden = false;
    field.focus();
  }

  for (const preset of root.querySelectorAll("[data-task-preset]")) {
    const questions = preset.dataset.selection.split(",");
    const fragment = taskFragment(preset.dataset.taskPreset, questions);
    if (!fragment) continue;
    const url = address(fragment);
    preset.href = url;
    const copy = preset.parentElement.querySelector("[data-task-preset-copy]");
    copy.hidden = false;
    copy.addEventListener("click", async () => {
      if (await copyTaskText(url)) {
        copy.textContent = "已复制";
      } else {
        showLink(url, questions.length);
        field.select();
        status.textContent = "链接已选中，可以手动复制。";
      }
    });
  }

  function refreshProgress() {
    try {
      const previous = localStorage.getItem(recentTaskKey);
      resume.hidden = !previous?.startsWith("#task/");
      if (!resume.hidden) resume.href = address(previous);
      const today = dateKey();
      const notes = readReviews(JSON.parse(localStorage.getItem(reviewStorageKey) || "[]"));
      const due = notes.filter(note => isDue(note, today)).length;
      review.textContent = due ? "今日有 " + due + " 道错题到期" : "打开错题本";
    } catch {
      review.textContent = "打开错题本";
    }
  }

  function updateSelection() {
    let total = 0;
    for (const {count, choices} of groups) {
      const selected = choices.filter(item => item.checked).length;
      total += selected;
      count.textContent = selected ? "已选 " + selected + " / " + choices.length : choices.length + " 题";
    }
    generate.disabled = total === 0;
    $("[data-task-count]").textContent = "已选 " + total + " 题";
    share.hidden = true;
  }

  form.addEventListener("change", updateSelection);
  name.addEventListener("input", () => { share.hidden = true; });
  form.addEventListener("submit", event => {
    event.preventDefault();
    const selected = new FormData(form).getAll("question");
    const fragment = taskFragment(name.value, selected);
    if (!fragment) return;
    showLink(address(fragment), selected.length);
  });
  $("[data-task-copy]").addEventListener("click", async () => {
    if (await copyTaskText(field.value)) {
      status.textContent = "链接已复制。";
    } else {
      field.focus();
      field.select();
      status.textContent = "链接已选中，可以手动复制。";
    }
  });

  form.hidden = false;
  updateSelection();
  refreshProgress();
  window.addEventListener("pageshow", refreshProgress);
  window.addEventListener("storage", event => {
    if (event.key === null || event.key === recentTaskKey || event.key === reviewStorageKey) refreshProgress();
  });
}
