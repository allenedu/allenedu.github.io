import {setMath} from "./math-renderer.mjs?v=school3";
import {mountPracticePlot} from "./practice-plot.mjs?v=1";
import {answerStatus, practiceProgressKey, practiceReviewId, progressFor, readResponses} from "./practice-state.mjs?v=2";
import {dateKey, isDue, newReview, readReviews, reviewResult, reviewStorageKey, withReviewLock} from "./study-state.mjs?v=2";
import {copyTaskText, readTask, recentTaskKey, taskProgressPrefix, taskReport} from "./task-state.mjs?v=1";

function create(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function link(text, href, className = "allen-text-link") {
  const anchor = create("a", className, text);
  anchor.href = href;
  return anchor;
}

function button(text, action, className = "practice-button") {
  const control = create("button", className, text);
  control.type = "button";
  control.addEventListener("click", () => action(control));
  return control;
}

function math(node, text) {
  const parts = text.split("$").map((part, index) => {
    if (index % 2 === 0) return document.createTextNode(part);
    const formula = create("span", "allen-tex");
    formula.setAttribute("aria-label", part);
    setMath(formula, part);
    if (!formula.dataset.mathRendered) formula.textContent = part;
    return formula;
  });
  node.replaceChildren(...parts);
}

const topicUrl = (topic, question = "") => (topic.taskRoute ?? "#" + topic.id) + (question ? "/" + question : "");
const progressKey = topic => topic.taskRoute ? taskProgressPrefix + topic.taskRoute : practiceProgressKey(topic.id);

function savedReviews() {
  return readReviews(JSON.parse(localStorage.getItem(reviewStorageKey) || "[]"));
}

function reviewDate(entry) {
  return new Intl.DateTimeFormat("zh-CN", {month: "long", day: "numeric"})
    .format(new Date(entry.next + "T00:00:00"));
}

async function addReviewQuestions(topic, questions, status, control) {
  control.disabled = true;
  try {
    const added = await withReviewLock(() => {
      const current = savedReviews();
      const byId = new Map(current.map(entry => [entry.id, entry]));
      let count = 0;
      for (const question of questions) {
        const sourceTopic = question.origin?.topic ?? topic;
        const item = question.origin?.question ?? question;
        const id = practiceReviewId(sourceTopic, item);
        const saved = byId.get(id);
        if (saved?.next) continue;
        const entry = saved ? reviewResult(saved, false) : newReview({
          title: sourceTopic.title + " · " + item.skill,
          subject: sourceTopic.subject,
          reason: "other",
          note: item.fix,
          source: {topic: sourceTopic.id, question: item.id}
        }, id);
        byId.set(id, entry);
        count++;
      }
      if (count) localStorage.setItem(reviewStorageKey, JSON.stringify([...byId.values()]));
      return count;
    });
    control.textContent = "已在错题本";
    status.textContent = added ? "已安排 " + added + " 道题从明天开始复做。" : "这些题已在错题本里，可以查看计划。";
  } catch {
    control.disabled = false;
    status.textContent = "当前浏览器无法保存错题，作答解析仍可查看。";
  }
}

async function recordReplay(topic, question, response, status) {
  try {
    status.textContent = await withReviewLock(() => {
      const entries = savedReviews();
      const id = practiceReviewId(topic, question);
      const entry = entries.find(item => item.id === id);
      if (!entry) return "这道题可以加入错题本，安排后续复习。";
      if (entry.next === null) return "这道题已标为掌握。";
      if (!isDue(entry, dateKey())) return "下次复习在 " + reviewDate(entry) + "。";
      const passed = answerStatus(question, response.answer) === "correct" && !response.hint;
      const updated = reviewResult(entry, passed);
      localStorage.setItem(reviewStorageKey, JSON.stringify(entries.map(item => item.id === id ? updated : item)));
      if (updated.next === null) return "已标为掌握。";
      return (passed ? "已通过本次复做。" : "已安排次日再练。") + "下次复习在 " + reviewDate(updated) + "。";
    });
  } catch {
    status.textContent = "本次答案已核对。当前浏览器无法更新错题本。";
  }
}

function startPractice(page) {
  const $ = selector => page.querySelector(selector);
  const catalog = $("[data-practice-catalog]");
  const session = $("[data-practice-session]");
  const area = $("[data-question-area]");
  const guide = $("[data-session-guide]");
  const title = $("[data-session-title]");
  const back = $("[data-practice-back]");
  const topicCards = [...catalog.querySelectorAll("[data-topic]")];
  const notice = $("[data-storage-notice]");
  const memory = new Map();
  let disposePlot;
  let storage = true;
  let topics;
  try {
    const loaded = JSON.parse($("[data-practice-data]").textContent);
    topics = new Map(loaded.map(topic => [topic.id, topic]));
    if (!topics.size) throw new Error("Empty practice catalog");
  } catch (error) {
    $("[data-practice-error]").hidden = false;
    console.error(error);
    return;
  }

  function unavailable() {
    storage = false;
    notice.hidden = false;
  }

  function loadResponses(topic) {
    const key = progressKey(topic);
    if (storage) {
      try {
        const raw = localStorage.getItem(key);
        const responses = readResponses(topic, raw ? JSON.parse(raw) : null);
        memory.set(key, responses);
      } catch { unavailable(); }
    }
    return memory.get(key) ?? {};
  }

  function updateResponses(topic, change) {
    const key = progressKey(topic);
    const apply = () => {
      const updated = change(loadResponses(topic));
      memory.set(key, updated);
      if (storage) {
        try { localStorage.setItem(key, JSON.stringify(updated)); }
        catch { unavailable(); }
        if (storage && topic.taskRoute) {
          try { localStorage.setItem(recentTaskKey, topic.taskRoute); }
          catch { /* Keep the answers saved even if the shortcut cannot be saved. */ }
        }
      }
      return updated;
    };
    return navigator.locks
      ? navigator.locks.request(key, apply)
      : Promise.resolve().then(apply);
  }

  function localLink(label, path) {
    const base = new URL(page.dataset.siteRoot, location.href);
    return link(label, new URL(path.slice(1), base).href);
  }

  function papersLink(topic) {
    return topic.papers
      ? localLink("找本课程的官方资料", topic.papers)
      : localLink("打开官方真题目录", "/publications/");
  }

  function variantLink(question) {
    if (!question.variant) return null;
    const [topicId, questionId] = question.variant.split("/");
    const target = topics.get(topicId)?.questions.find(item => item.id === questionId);
    if (!target || target === question) return null;
    return link("练一道同考点题", "#variant/" + topicId + "/" + questionId, "allen-button allen-button-outline");
  }

  function refreshCatalog() {
    let finished = 0;
    let recent;
    for (const card of topicCards) {
      const topic = topics.get(card.dataset.topic);
      const progress = progressFor(topic, loadResponses(topic));
      const full = progress.remaining.length === 0;
      finished += Number(full);
      const action = card.querySelector("[data-topic-link]");
      action.textContent = full ? "查看小结" : progress.attempted ? "继续练习" : "开始练习";
      action.setAttribute("aria-label", action.textContent + " " + topic.title);
      const work = full
        ? "已答对 " + progress.correct + " / " + topic.questions.length
        : progress.attempted ? "已作答 " + progress.attempted + " / " + topic.questions.length
        : topic.questions.length + " 题";
      card.querySelector("[data-topic-progress]").textContent = (topic.format === "graph" ? "读图 · " : "") + work;
      if (!full && progress.last > (recent?.last ?? 0)) recent = {topic, last: progress.last};
    }
    $("[data-topic-total]").textContent = finished + " / " + topics.size;
    const resume = $("[data-practice-resume]");
    resume.hidden = !recent;
    if (recent) {
      resume.href = topicUrl(recent.topic);
      resume.textContent = "继续练习 · " + recent.topic.title;
    }
    const review = $("[data-review-count]");
    try {
      const today = dateKey();
      const due = savedReviews().filter(entry => isDue(entry, today)).length;
      review.textContent = due ? due + " 题到期，去复做" : "0 题 · 打开错题本";
    } catch { review.textContent = "打开错题本"; }
    $("[data-practice-overview]").hidden = false;
  }

  function fillGuide(topic, responses, question, mode) {
    guide.replaceChildren();
    const heading = mode === "review" ? "按期复做" : mode === "variant" ? "同考点变式" : "本组进度";
    guide.setAttribute("aria-label", heading);
    if (mode === "review") {
      guide.append(create("h2", "", "按期复做"),
        create("p", "", "到期的错题提交后会更新复习日期。使用提示后可在次日再练。"),
        link("返回错题本", page.dataset.reviewUrl));
      return;
    }
    if (mode === "variant") {
      guide.append(create("h2", "", "同考点变式"),
        create("p", "", "独立完成这一题，再用解析检查刚才的方法。"),
        link("进入完整专题", topicUrl(topic)));
      return;
    }
    const progress = progressFor(topic, responses);
    const label = create("p", "practice-guide-progress", "已作答 " + progress.attempted + " / " + topic.questions.length);
    const meter = create("progress");
    meter.max = topic.questions.length;
    meter.value = progress.attempted;
    meter.setAttribute("aria-label", "已作答题数");
    const steps = create("ol", "practice-steps");
    for (const [index, item] of topic.questions.entries()) {
      const response = responses[item.id];
      const state = response ? progress.review.includes(item) ? "待巩固" : "已做对" : "待作答";
      const jump = link(String(index + 1), topicUrl(topic, item.id), "practice-step");
      jump.dataset.state = state;
      jump.setAttribute("aria-label", "第 " + (index + 1) + " 题 " + state);
      jump.title = item.skill + " · " + state;
      if (question === item) jump.setAttribute("aria-current", "step");
      const step = create("li");
      step.append(jump);
      steps.append(step);
    }
    guide.append(create("h2", "", "本组进度"), label, meter, steps);
    if (topic.taskRoute) guide.append(create("p", "", "任务进度保存在当前浏览器，可以稍后继续。"));
    if (question) {
      if (progress.attempted) {
        guide.append(link(topic.taskRoute ? "查看任务小结" : "查看本组小结", topicUrl(topic, "result")));
      }
      if (topic.lab) guide.append(localLink(topic.lab_label, topic.lab));
      guide.append(papersLink(topic));
    }
  }

  function showSummary(topic, responses) {
    const progress = progressFor(topic, responses);
    const panel = create("article", "practice-panel practice-summary");
    panel.append(create("h2", "", topic.taskRoute ? "任务小结" : "本组小结"));
    const measures = create("div", "practice-measures");
    for (const [value, label] of [[progress.attempted + " / " + topic.questions.length, "已作答"],
      [progress.correct, "答对"], [progress.independent, "无提示答对"]]) {
      const measure = create("div");
      measure.append(create("strong", "", String(value)), create("span", "", label));
      measures.append(measure);
    }
    panel.append(measures);
    if (progress.review.length) {
      panel.append(create("h3", "", "待巩固"),
        create("p", "", "这里包含答错、跳过和使用提示的题目。"));
      const missed = create("ul", "practice-missed");
      for (const question of progress.review) {
        const item = create("li");
        const label = question.origin ? question.origin.topic.title + " · " + question.skill : question.skill;
        item.append(link(label, topicUrl(topic, question.id)));
        missed.append(item);
      }
      panel.append(missed);
    } else if (progress.attempted) {
      panel.append(create("p", "", progress.remaining.length
        ? "已作答的题都独立做对了，可以继续完成本组。"
        : "本组已全部独立做对，可以继续练对应课程的官方真题。"));
    }
    const actions = create("div", "allen-button-row practice-actions");
    const status = create("p", "practice-status");
    status.setAttribute("role", "status");
    if (progress.review.length) {
      actions.append(button("将待巩固题加入错题本", control => addReviewQuestions(topic, progress.review, status, control), "allen-button"));
    }
    if (progress.remaining.length) {
      actions.append(link("继续答题", topicUrl(topic, progress.remaining[0].id), "allen-button allen-button-outline"));
    } else {
      actions.append(button(topic.taskRoute ? "重做此任务" : "重新练一组", async control => {
        control.disabled = true;
        try {
          await updateResponses(topic, () => ({}));
          location.hash = topicUrl(topic, topic.questions[0].id);
        } catch {
          control.disabled = false;
          status.textContent = "暂时无法开始新一轮，请重试。";
        }
      }));
    }
    let report;
    if (topic.taskRoute && progress.attempted) {
      report = create("textarea", "practice-task-report");
      report.rows = 7;
      report.readOnly = true;
      report.hidden = true;
      report.setAttribute("aria-label", "任务小结文本");
      report.value = taskReport(topic, progress, new URL(topic.taskRoute, location.href).href);
      actions.append(button("复制任务小结", async () => {
        if (await copyTaskText(report.value)) {
          status.textContent = "任务小结已复制。";
        } else {
          report.hidden = false;
          report.focus();
          report.select();
          status.textContent = "已选中小结文本，可以手动复制。";
        }
      }));
    }
    actions.append(papersLink(topic));
    if (topic.lab) actions.append(localLink(topic.lab_label, topic.lab));
    panel.append(actions, status);
    if (report) panel.append(report);
    area.replaceChildren(panel);
    fillGuide(topic, responses);
  }

  function showQuestion(topic, question, mode, responses) {
    const skeleton = $("[data-question-template]").content.cloneNode(true);
    area.replaceChildren(skeleton);
    const q = selector => area.querySelector(selector);
    const form = q("[data-answer-form]");
    const answerError = q("[data-answer-error]");
    const hintBox = q("[data-hint-box]");
    const answerActions = q("[data-answer-actions]");
    const answerField = form.elements.namedItem("numeric");
    const step = topic.questions.indexOf(question) + 1;
    const label = mode === "review" ? "错题复做" : mode === "variant" ? "同考点变式" : "第 " + step + " 题";
    q("[data-question-skill]").textContent = label + " · " + question.skill;
    math(q("[data-prompt]"), question.en);
    math(q("[data-translation]"), question.zh);
    math(q("[data-hint]"), question.hint);
    if (question.graph) disposePlot = mountPracticePlot(q("[data-question-plot]"), question.graph, math);
    q("[data-choice-group]").hidden = !question.options;
    q("[data-number-group]").hidden = Boolean(question.options);
    q("[data-unit]").textContent = question.unit ?? "";
    const choices = [];
    for (const [index, option] of (question.options ?? []).entries()) {
      const label = create("label", "practice-option");
      const input = create("input");
      input.type = "radio";
      input.name = "choice";
      input.value = String(index);
      const copy = create("span");
      math(copy, option);
      label.append(input, create("span", "practice-option-letter", "ABCD"[index]), copy);
      q("[data-choice-list]").append(label);
      choices.push({label, input, index});
    }
    let hintUsed = false;
    let checking = false;
    hintBox.addEventListener("toggle", () => { if (hintBox.open) hintUsed = true; });
    form.addEventListener("input", () => { answerError.textContent = ""; });

    const feedback = q("[data-feedback]");
    const verdict = q("[data-verdict]");
    const resultActions = q("[data-feedback-actions]");
    const reviewStatus = q("[data-review-status]");

    function giveFeedback(response, current, focus) {
      const result = answerStatus(question, response.answer);
      feedback.dataset.result = result;
      verdict.textContent = result === "correct" ? response.hint ? "答对了 · 可再独立做一次" : "答对了"
        : result === "skipped" ? "先看解法" : "再核对这一步";
      for (const {label, input, index} of choices) {
        input.checked = response.answer === index;
        input.disabled = true;
        if (index === question.answer) label.dataset.answer = "correct";
        else if (input.checked) label.dataset.answer = "incorrect";
      }
      answerField.value = typeof response.answer === "string" ? response.answer : "";
      answerField.readOnly = true;
      const correct = question.options ? "ABCD"[question.answer] + " · " + question.options[question.answer]
        : "$" + question.answer + "$" + (question.unit ? " " + question.unit : "");
      math(q("[data-correct-answer]"), "答案是 " + correct);
      math(q("[data-solution]"), question.solution);
      q("[data-fix]").textContent = question.fix;
      answerActions.hidden = true;
      answerError.textContent = "";
      if (mode === "review") {
        resultActions.append(link("返回错题本", page.dataset.reviewUrl, "allen-button"));
      } else if (mode === "variant") {
        resultActions.append(link("进入完整专题", topicUrl(topic), "allen-button"));
      } else {
        const next = progressFor(topic, current).remaining[0];
        const label = next ? "继续答题" : topic.taskRoute ? "查看任务小结" : "查看本组小结";
        resultActions.append(link(label, topicUrl(topic, next ? next.id : "result"), "allen-button"));
      }
      if (mode !== "variant" && !topic.taskRoute) {
        const variant = variantLink(question);
        if (variant) resultActions.append(variant);
      }
      if (result !== "correct" || response.hint) {
        resultActions.append(button("加入错题本", control => addReviewQuestions(topic, [question], reviewStatus, control)));
      }
      feedback.hidden = false;
      fillGuide(topic, current, question, mode);
      if (focus) verdict.focus();
    }

    async function submit(skip) {
      if (checking) return;
      const selected = choices.find(({input}) => input.checked);
      const answer = skip ? null : question.options ? selected?.index : answerField.value.trim();
      if (answerStatus(question, answer) === "invalid") {
        answerError.textContent = question.options ? "请先选一个答案。" : "请输入有效数值，如小数或分数。";
        (question.options ? choices[0].input : answerField).focus();
        return;
      }
      checking = true;
      const response = {answer, hint: hintUsed || hintBox.open, checkedAt: Date.now()};
      try {
        if (mode) {
          giveFeedback(response, responses, true);
          if (mode === "review") await recordReplay(topic, question, response, reviewStatus);
          return;
        }
        const current = await updateResponses(topic, existing =>
          Object.hasOwn(existing, question.id) ? existing : {...existing, [question.id]: response});
        if (form.isConnected) giveFeedback(current[question.id], current, true);
      } catch {
        checking = false;
        answerError.textContent = "暂时无法提交，请重试。";
      }
    }

    form.addEventListener("submit", event => { event.preventDefault(); submit(false); });
    q("[data-skip]").addEventListener("click", () => submit(true));
    if (!mode && responses[question.id]) {
      checking = true;
      giveFeedback(responses[question.id], responses, false);
    } else fillGuide(topic, responses, question, mode);
  }

  function showRoute(focus = false) {
    disposePlot?.();
    disposePlot = undefined;
    const [first, second, third, fourth] = location.hash.slice(1).split("/");
    const mode = first === "review" || first === "variant" ? first : undefined;
    const taskRoute = first === "task";
    const topic = taskRoute ? readTask(second, third, topics) : topics.get(mode ? second : first);
    const id = taskRoute ? fourth : mode ? third : second;
    const item = topic?.questions.find(question => question.id === id);
    const useSession = Boolean(topic && (!mode || item));
    $("[data-task-invalid]").hidden = !taskRoute || useSession;
    session.hidden = !useSession;
    catalog.hidden = useSession;
    if (!useSession) {
      refreshCatalog();
      if (focus) catalog.scrollIntoView();
      return;
    }
    title.textContent = topic.title;
    $("[data-session-course]").textContent = topic.course;
    back.textContent = taskRoute ? "返回学习任务" : "返回专题";
    back.href = taskRoute ? page.dataset.tasksUrl : "#topics";
    const responses = loadResponses(topic);
    const question = item ?? progressFor(topic, responses).remaining[0];
    if (!question || id === "result") showSummary(topic, responses);
    else showQuestion(topic, question, mode, responses);
    if (focus) title.focus();
  }

  const filters = [...$("[data-practice-filters]").querySelectorAll("button")];
  for (const control of filters) {
    control.addEventListener("click", () => {
      const chosen = control.dataset.filter;
      for (const item of filters) item.setAttribute("aria-pressed", String(item === control));
      let count = 0;
      for (const card of topicCards) {
        card.hidden = chosen !== "all" && card.dataset.subject !== chosen && card.dataset.format !== chosen;
        count += Number(!card.hidden);
      }
      $("[data-filter-count]").textContent = "显示 " + count + " 个专题";
    });
  }
  $("[data-practice-filters]").hidden = false;

  window.addEventListener("hashchange", () => showRoute(true));
  window.addEventListener("storage", event => {
    if (!catalog.hidden && (event.key === null || event.key === reviewStorageKey
      || event.key.startsWith("allen-practice-v1-"))) refreshCatalog();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && !catalog.hidden) refreshCatalog();
  });
  showRoute(Boolean(location.hash));
}

const root = document.querySelector("[data-practice]");
if (root) startPractice(root);
