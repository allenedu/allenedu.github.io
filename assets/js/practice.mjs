import {feedbackForm} from "./question-feedback.mjs";
import {relatedQuestions} from "./exam-plan.mjs";
import {mountQuestionImage} from "./catalog-content.mjs";
import {loadPracticeCatalog} from "./practice-catalog.mjs";
import {appendMath as math} from "./question-math.mjs?v=3";
import {mountPracticePlot} from "./practice-plot.mjs?v=1";
import {answerStatus, practiceReviewId, progressFor, readResponses} from "./practice-state.mjs?v=4";
import {clockText, dateKey, isDue, newReview, readReviews, reasons, reviewResult, reviewStorageKey, withReviewLock} from "./study-state.mjs?v=2";
import {copyTaskText, readTask, recentTaskKey, taskProgressPrefix, taskReport} from "./task-state.mjs?v=1";
import {challengePrefix, durationText, favoritesKey, readFavorites, readLocal, recordActivity, toggleFavorite,
  topicProgressPrefix, topicStats} from "./learning-progress.mjs?v=2";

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


const topicUrl = (topic, question = "") => (topic.taskRoute ?? "#" + topic.id) + (question ? "/" + question : "");
const progressKey = topic => topic.taskRoute ? taskProgressPrefix + topic.taskRoute : topicProgressPrefix + topic.id;

function challengeDeadline(topic) {
  if (!topic.taskRoute) return 0;
  try {
    const deadline = readLocal(challengePrefix + topic.taskRoute, null)?.deadline;
    return Number.isSafeInteger(deadline) && deadline > 0 ? deadline : 0;
  } catch {return 0;}
}

function savedReviews() {
  return readReviews(JSON.parse(localStorage.getItem(reviewStorageKey) || "[]"));
}

function reviewDate(entry) {
  return new Intl.DateTimeFormat("zh-CN", {month: "long", day: "numeric"})
    .format(new Date(entry.next + "T00:00:00"));
}

async function addReviewQuestions(topic, questions, status, control, reason = "other") {
  control.disabled = true;
  try {
    const added = await withReviewLock(() => {
      const current = savedReviews();
      const byId = new Map(current.map(entry => [entry.id, entry]));
      let count = 0;
      let changed = false;
      for (const question of questions) {
        const sourceTopic = question.origin?.topic ?? topic;
        const item = question.origin?.question ?? question;
        const id = practiceReviewId(sourceTopic, item);
        const saved = byId.get(id);
        if (saved?.next) {
          if (reason !== "other" && reason !== saved.reason) {
            byId.set(id, {...saved, reason, updatedAt: Math.max(Date.now(), saved.updatedAt + 1)});
            changed = true;
          }
          continue;
        }
        const entry = saved ? reviewResult({...saved, reason: reason === "other" ? saved.reason : reason}, false) : newReview({
          title: sourceTopic.title + " · " + item.skill,
          subject: sourceTopic.subject,
          reason,
          note: item.fix,
          source: {topic: sourceTopic.id, question: item.id}
        }, id);
        byId.set(id, entry);
        count++;
      }
      if (count || changed) localStorage.setItem(reviewStorageKey, JSON.stringify([...byId.values()]));
      return count;
    });
    control.textContent = "已在错题本";
    status.textContent = added ? "已安排 " + added + " 道题从明天开始复做。" : "题目已在错题本，可查看错因和复习日期。";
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

async function startPractice(page) {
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
  let challengeClock;
  let stopQuestionTimer;
  const damaged = new Set();
  let storage = true;
  let topics;
  try {
    const loaded = await loadPracticeCatalog(page.dataset.catalog);
    topics = new Map(loaded.map(topic => [topic.id, topic]));
    if (!topics.size) throw new Error("Empty practice catalog");
  } catch (error) {
    $("[data-practice-error]").hidden = false;
    console.error(error);
    return;
  }

  function unavailable(disable = false) {
    if (disable) storage = false;
    notice.hidden = false;
  }

  function loadResponses(topic) {
    const key = progressKey(topic);
    if (storage && !damaged.has(key)) {
      let raw;
      try { raw = localStorage.getItem(key); }
      catch { unavailable(true); }
      if (storage) {
        try {
          const parsed = raw === null ? {} : JSON.parse(raw);
          if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new TypeError("Invalid practice data");
          memory.set(key, readResponses(topic, parsed));
        } catch {
          damaged.add(key);
          unavailable();
        }
      }
    }
    return memory.get(key) ?? {};
  }

  function updateResponses(topic, change) {
    const key = progressKey(topic);
    const apply = () => {
      const updated = change(loadResponses(topic));
      memory.set(key, updated);
      if (storage && !damaged.has(key)) {
        try { localStorage.setItem(key, JSON.stringify(updated)); }
        catch { damaged.add(key); unavailable(); }
        if (!damaged.has(key) && topic.taskRoute) {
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
    clearInterval(challengeClock);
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
    if (topic.taskRoute) guide.append(create("p", "", storage
      ? "任务进度保存在当前浏览器，可以稍后继续。" : "当前浏览器未保存任务进度。"));
    const deadline = challengeDeadline(topic);
    if (deadline && progress.remaining.length) {
      const clock = create("p", "practice-challenge-time");
      clock.setAttribute("role", "timer");
      clock.setAttribute("aria-label", "挑战剩余时间");
      const updateClock = () => {
        const left = deadline - Date.now();
        clock.textContent = left > 0 ? "挑战剩余 " + clockText(left) : "挑战时间到，可以继续作答";
        if (left <= 0) clearInterval(challengeClock);
      };
      guide.append(clock);
      challengeClock = setInterval(updateClock, 1000);
      updateClock();
    }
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
    const stats = topicStats(topic, responses);
    const deadline = challengeDeadline(topic);
    const panel = create("article", "practice-panel practice-summary");
    panel.append(create("h2", "", topic.taskRoute ? "任务小结" : "本组小结"));
    const measures = create("div", "practice-measures");
    for (const [value, label] of [[progress.attempted + " / " + topic.questions.length, "已作答"],
      [progress.correct, "答对"], [progress.independent, "无提示答对"],
      [stats.attempted ? Math.round(100 * stats.correct / stats.attempted) + "%" : "—", "正确率"]]) {
      const measure = create("div");
      measure.append(create("strong", "", String(value)), create("span", "", label));
      measures.append(measure);
    }
    panel.append(measures);
    if (stats.timed) panel.append(create("p", "", stats.timed + " 题计时共 " + durationText(stats.duration)));
    if (deadline && !progress.remaining.length) {
      const onTime = Object.values(responses).filter(response => response.checkedAt <= deadline).length;
      panel.append(create("p", "", onTime === stats.total ? "挑战按时完成。" : "限时内提交 " + onTime + " / " + stats.total + " 题。"));
    }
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
      actions.append(button(deadline ? "再抽一组挑战" : topic.taskRoute ? "重做此任务" : "重新练一组", async control => {
        if (deadline) { location.href = page.dataset.studyUrl + "#question-list"; return; }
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
    actions.append(papersLink(topic), link("看学习周报", page.dataset.studyUrl + "#weekly"));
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
    let resumed = document.hidden ? null : performance.now();
    let visibleMs = 0;
    function pauseTiming() {
      if (resumed !== null) visibleMs += Math.max(0, performance.now() - resumed);
      resumed = null;
    }
    function trackVisibility() {
      if (document.hidden) pauseTiming();
      else if (resumed === null) resumed = performance.now();
    }
    document.addEventListener("visibilitychange", trackVisibility);
    const step = topic.questions.indexOf(question) + 1;
    const label = mode === "review" ? "错题复做" : mode === "variant" ? "同考点变式" : "第 " + step + " 题";
    q("[data-question-skill]").textContent = label + " · " + question.skill;
    const sourceTopic = question.origin?.topic ?? topic;
    const sourceQuestion = question.origin?.question ?? question;
    const reference = sourceTopic.id + "/" + sourceQuestion.id;
    const favorite = q("[data-question-favorite]");
    const favoriteLabel = on => {
      favorite.textContent = on ? "已收藏" : "收藏";
      favorite.setAttribute("aria-pressed", String(on));
    };
    try {favoriteLabel(readFavorites().includes(reference));}
    catch {favorite.disabled = true; unavailable();}
    favorite.addEventListener("click", async () => {
      favorite.disabled = true;
      try {favoriteLabel((await toggleFavorite(reference)).includes(reference));}
      catch {unavailable();}
      finally {favorite.disabled = false;}
    });
    const feedbackLink = q("[data-question-report]");
    const details = ["题目：" + sourceTopic.title + " · " + sourceQuestion.skill,
      "题号：" + reference, "题库版本：" + page.dataset.catalog.split("?v=").at(-1), "链接：" + new URL("#variant/" + reference, location.href).href,
      "", "请描述问题（题面、答案、计算或排版）："].join("\n");
    feedbackLink.href = "mailto:" + page.dataset.feedbackEmail + "?subject="
      + encodeURIComponent("Allen智学题目反馈 · " + reference) + "&body=" + encodeURIComponent(details);
    feedbackLink.title = "打开邮件草稿，填写后由你发送";
    form.after(feedbackForm(reference,page.dataset.catalog.split("?v=").at(-1)));
    math(q("[data-prompt]"), question.en);
    math(q("[data-translation]"), question.zh);
    math(q("[data-hint]"), question.hint);
    mountQuestionImage(q("[data-question-plot]"), question.image, page.dataset.siteRoot);
    if (question.graph) disposePlot = mountPracticePlot(q("[data-question-plot]"), question.graph, math);
    if (question.image) q("[data-question-plot]").hidden = false;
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

    function stopTiming() {
      pauseTiming();
      document.removeEventListener("visibilitychange", trackVisibility);
    }
    stopQuestionTimer = stopTiming;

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
      if (mode !== "variant" && !topic.taskRoute && (result !== "correct" || response.hint || question.variant)) {
        for (const related of relatedQuestions(topics,reference,sourceQuestion)) {
          resultActions.append(link(related.kind === "variant" ? "练一道同考点题" : "同专题 · " + related.title,
            "#variant/" + related.ref,"allen-button allen-button-outline"));
        }
      }
      if (result !== "correct" || response.hint) {
        const field = create("label", "practice-review-reason", "这题卡在哪里？");
        const reason = create("select");
        for (const [value, label] of Object.entries(reasons)) {
          const option = create("option", "", label);
          option.value = value;
          reason.append(option);
        }
        reason.value = "other";
        try {
          const recorded = savedReviews().find(entry => entry.id === practiceReviewId(sourceTopic, sourceQuestion));
          if (recorded) reason.value = recorded.reason;
        } catch { /* The answer feedback can still be read. */ }
        field.append(reason);
        resultActions.before(field);
        resultActions.append(button("保存错因并安排复做",
          control => addReviewQuestions(topic, [question], reviewStatus, control, reason.value)));
      }
      if (response.durationMs !== undefined) {
        answerError.textContent = "";
        verdict.after(create("p", "practice-storage-copy", "本题用时 " + durationText(response.durationMs)));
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
      stopTiming();
      const response = {answer, hint: hintUsed || hintBox.open, checkedAt: Date.now(), durationMs: Math.round(visibleMs)};
      const log = () => recordActivity(sourceTopic.id, answerStatus(question, answer),
        response.durationMs, mode, new Date(response.checkedAt), {...response, ref: reference}).catch(() => {
          unavailable();
          reviewStatus.textContent ||= "学习历史无法记录。本题的答题反馈仍可查看。";
        });
      try {
        if (mode) {
          giveFeedback(response, responses, true);
          if (mode === "review") await recordReplay(topic, question, response, reviewStatus);
          await log();
          return;
        }
        const current = await updateResponses(topic, existing =>
          Object.hasOwn(existing, question.id) ? existing : {...existing, [question.id]: response});
        if (form.isConnected) giveFeedback(current[question.id], current, true);
        if (current[question.id] === response) await log();
      } catch {
        checking = false;
        trackVisibility();
        document.addEventListener("visibilitychange", trackVisibility);
        answerError.textContent = "暂时无法提交，请重试。";
      }
    }

    form.addEventListener("submit", event => { event.preventDefault(); submit(false); });
    q("[data-skip]").addEventListener("click", () => submit(true));
    if (!mode && responses[question.id]) {
      checking = true;
      stopTiming();
      giveFeedback(responses[question.id], responses, false);
    } else fillGuide(topic, responses, question, mode);
  }

  function showRoute(focus = false) {
    disposePlot?.();
    stopQuestionTimer?.();
    clearInterval(challengeClock);
    disposePlot = stopQuestionTimer = undefined;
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
      || event.key === favoritesKey || event.key.startsWith(topicProgressPrefix))) refreshCatalog();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && !catalog.hidden) refreshCatalog();
  });
  showRoute(Boolean(location.hash));
}

const root = document.querySelector("[data-practice]");
if (root) void startPractice(root);
