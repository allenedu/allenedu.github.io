import {setFormulaText} from "./math-fragments.mjs?v=1";
import {mountPracticePlot} from "./practice-plot.mjs?v=1";
import {clockText, dateKey, isDue, newReview, readReviews, reviewResult, reviewStorageKey, withReviewLock} from "./study-state.mjs?v=2";
import {expireAttempt, gradeAttempt, quizReviewId, quizStatus, quizStorageKey, readAttempt, startAttempt} from "./quiz-state.mjs?v=1";

const names = {correct: "答对", incorrect: "答错", blank: "未作答", invalid: "数值格式待检查"};

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(text, action, className = "practice-button") {
  const control = element("button", className, text);
  control.type = "button";
  control.addEventListener("click", () => action(control));
  return control;
}

function link(text, href, className = "allen-text-link") {
  const anchor = element("a", className, text);
  anchor.href = href;
  return anchor;
}

const reviews = () => readReviews(JSON.parse(localStorage.getItem(reviewStorageKey) || "[]"));

async function saveMistakes(set, questions) {
  return withReviewLock(() => {
    const entries = new Map(reviews().map(entry => [entry.id, entry]));
    let added = 0;
    for (const question of questions) {
      const id = quizReviewId(set, question);
      const existing = entries.get(id);
      if (existing?.next) continue;
      const entry = existing ? reviewResult(existing, false) : newReview({
        title: set.title + " · " + question.skill,
        subject: set.subject,
        reason: "other",
        note: question.trap,
        source: {topic: "exam-" + set.id, question: question.id}
      }, id);
      entries.set(id, entry);
      added++;
    }
    if (added) localStorage.setItem(reviewStorageKey, JSON.stringify(Array.from(entries.values())));
    return added;
  });
}

async function updateReplay(set, question, correct) {
  return withReviewLock(() => {
    const entries = reviews();
    const id = quizReviewId(set, question);
    const index = entries.findIndex(entry => entry.id === id);
    if (index < 0) return "可以从自测结果页将这道题加入错题本。";
    const entry = entries[index];
    if (entry.next === null) return "这道题已标为掌握。";
    if (!isDue(entry, dateKey())) return "这道题的下次复习日期是 " + entry.next + "。";
    const next = reviewResult(entry, correct);
    entries[index] = next;
    localStorage.setItem(reviewStorageKey, JSON.stringify(entries));
    return next.next === null ? "已完成间隔复习，标为掌握。" : "下次复习日期已更新为 " + next.next + "。";
  });
}

function startQuiz(page) {
  const $ = selector => page.querySelector(selector);
  const catalog = $("[data-quiz-catalog]");
  const stage = $("[data-quiz-stage]");
  const body = $("[data-quiz-body]");
  const title = $("[data-quiz-title]");
  const back = $("[data-quiz-back]");
  const sets = new Map(JSON.parse($("[data-quiz-data]").textContent).map(group => [group.id, {
    id: group.id,
    title: group.title,
    course: group.course,
    subject: group.subject,
    minutes: group.minutes,
    papers: group.papers,
    written: group.written,
    questions: group.items.map(item => ({...item.quiz, id: item.id, skill: item.title, trap: item.trap, practice: item.practice}))
  }]));
  const memory = new Map();
  let persistent = true;
  let timer;
  let activeSet;
  let activeForm;
  let disposePlots = [];

  function storageUnavailable() {
    persistent = false;
    $("[data-quiz-storage]").hidden = false;
  }

  function load(set) {
    if (persistent) {
      try {
        const value = JSON.parse(localStorage.getItem(quizStorageKey(set.id)) || "null");
        memory.set(set.id, readAttempt(set, value));
      } catch { storageUnavailable(); }
    }
    return expireAttempt(memory.get(set.id) ?? null);
  }

  function change(set, operation) {
    const apply = () => {
      const next = operation(load(set));
      memory.set(set.id, next);
      if (persistent) {
        try {
          const key = quizStorageKey(set.id);
          if (next) localStorage.setItem(key, JSON.stringify(next));
          else localStorage.removeItem(key);
        } catch { storageUnavailable(); }
      }
      return next;
    };
    return navigator.locks ? navigator.locks.request(quizStorageKey(set.id), apply) : Promise.resolve().then(apply);
  }

  function reviewLink(set, question) {
    return link("复习对应知识点", page.dataset.revisionUrl + "#card-" + set.id + "-" + question.id);
  }

  function variantLink(question) {
    return link("去做一道同考点题", page.dataset.practiceUrl + "#variant/" + question.practice);
  }

  function refreshCatalog() {
    for (const control of catalog.querySelectorAll("[data-quiz-set]")) {
      const set = sets.get(control.dataset.quizSet);
      const attempt = load(set);
      const label = !attempt ? "打开自测" : attempt.submittedAt === null ? "继续作答" : "查看上次结果";
      control.textContent = label;
      control.setAttribute("aria-label", label + " " + set.title);
    }
  }

  function questionCard(question, index, attempt, markable = false) {
    const card = element("article", "practice-panel quiz-question");
    if (markable) card.tabIndex = -1;
    card.append(element("h2", "", "第 " + (index + 1) + " 题 · " + question.skill));
    const prompt = element("p", "practice-prompt");
    prompt.lang = "en";
    setFormulaText(prompt, question.en);
    card.append(prompt);

    const translation = element("details", "practice-disclosure");
    const chinese = element("p");
    setFormulaText(chinese, question.zh);
    translation.append(element("summary", "", "查看中文题意"), chinese);
    card.append(translation);
    if (question.graph) {
      const plot = element("div");
      card.append(plot);
      // Measure the canvas once the question is attached.
      queueMicrotask(() => {
        if (plot.isConnected) disposePlots.push(mountPracticePlot(plot, question.graph, setFormulaText));
      });
    }

    const previous = attempt?.answers[question.id];
    let field;
    let value;
    if (question.options) {
      const choices = element("fieldset", "practice-options");
      choices.append(element("legend", "", "选择一个答案"));
      const list = element("div", "quiz-options");
      const inputs = [];
      question.options.forEach((option, choiceIndex) => {
        const label = element("label", "practice-option");
        const input = element("input");
        input.type = "radio";
        input.name = "quiz-" + question.id;
        input.value = String(choiceIndex);
        input.checked = previous === choiceIndex;
        const copy = element("span");
        setFormulaText(copy, option);
        label.append(input, element("span", "practice-option-letter", "ABCD"[choiceIndex]), copy);
        list.append(label);
        inputs.push(input);
      });
      choices.append(list);
      card.append(choices);
      field = inputs[0];
      value = () => inputs.findIndex(input => input.checked);
    } else {
      const number = element("div", "practice-number");
      field = element("input");
      field.type = "text";
      field.id = "quiz-answer-" + question.id;
      field.inputMode = "decimal";
      field.maxLength = 48;
      field.autocomplete = "off";
      field.placeholder = "整数、小数或分数";
      field.value = typeof previous === "string" ? previous : "";
      const label = element("label", "", "填写数值");
      label.htmlFor = field.id;
      const line = element("div");
      const unit = element("span");
      setFormulaText(unit, question.unit || "");
      line.append(field, unit);
      number.append(label, line);
      card.append(number);
      value = () => field.value.trim();
    }
    let mark;
    if (markable) {
      const label = element("label", "quiz-mark");
      mark = element("input");
      mark.type = "checkbox";
      mark.checked = attempt.marked.includes(question.id);
      label.append(mark, element("span", "", "标记回看"));
      card.append(label);
    }
    return {card, field, mark, value: () => {
      const answer = value();
      return answer === -1 || answer === "" ? undefined : answer;
    }};
  }

  function answerText(question, answer) {
    if (question.options) return "ABCD"[answer] + " · " + question.options[answer];
    return "$" + answer + "$" + (question.unit ? " " + question.unit : "");
  }

  function solution(set, question, status, answer) {
    const block = element("div", "quiz-solution");
    const verdict = element("p", "quiz-verdict", names[status]);
    verdict.dataset.grade = status;
    block.append(verdict);
    if (answer !== undefined) {
      const student = element("p");
      if (question.options) setFormulaText(student, "你的答案 " + answerText(question, answer));
      else student.textContent = "你的答案 " + answer;
      block.append(student);
    }
    const correct = element("p"), explanation = element("p");
    setFormulaText(correct, "正确答案 " + answerText(question, question.answer));
    setFormulaText(explanation, question.solution);
    const actions = element("div", "allen-button-row practice-actions");
    actions.append(reviewLink(set, question));
    if (question.practice) actions.append(variantLink(question));
    block.append(correct, explanation, actions);
    return block;
  }

  function showStart(set) {
    const panel = element("article", "practice-panel quiz-start");
    panel.append(element("h2", "", "开始前"),
      element("p", "", set.questions.length + " 道题。答题时可标记回看，交卷后查看解析和复习入口。"),
      element("p", "", "限时作答会在计时结束时交卷。刷新页面可从当前浏览器恢复记录。"));
    const actions = element("div", "allen-button-row practice-actions");
    const message = element("p", "practice-status");
    message.setAttribute("role", "status");
    function begin(timed) {
      return async control => {
        control.disabled = true;
        try {
          const used = await change(set, current => current ?? startAttempt(set, timed));
          if (panel.isConnected && used) showRoute(true);
        } catch {
          control.disabled = false;
          message.textContent = "暂时无法开始，请重试。";
        }
      };
    }
    actions.append(button("限时 " + set.minutes + " 分钟开始", begin(true), "allen-button"),
      button("不限时开始", begin(false)));
    panel.append(actions, message);
    body.replaceChildren(panel);
  }

  function showAttempt(set, attempt) {
    const panel = element("div", "quiz-workspace");
    const bar = element("div", "practice-guide quiz-toolbar");
    const progress = element("p", "practice-guide-progress");
    const clock = element("strong", "quiz-clock");
    const picks = element("div", "quiz-jumps");
    picks.setAttribute("role", "group");
    picks.setAttribute("aria-label", "题目导航");
    bar.append(progress, clock, picks);
    const form = element("form", "quiz-form");
    activeForm = form;
    const fields = set.questions.map((question, index) => questionCard(question, index, attempt, true));
    for (const view of fields) form.append(view.card);
    form.addEventListener("submit", event => event.preventDefault());

    const confirmPanel = element("section", "practice-panel quiz-confirm");
    confirmPanel.hidden = true;
    const confirmTitle = element("h2", "", "交卷前检查");
    confirmTitle.tabIndex = -1;
    const confirmText = element("p");
    const confirmActions = element("div", "allen-button-row practice-actions");
    const message = element("p", "practice-status");
    message.setAttribute("role", "status");
    const prepare = button("检查作答并交卷", async () => {
      const current = await safelyChange(state => state);
      if (!current || current.submittedAt !== null) return;
      confirmPanel.hidden = false;
      refresh(current);
      confirmTitle.focus();
    }, "allen-button");
    const submit = button("确认交卷", async control => {
      control.disabled = true;
      const current = await safelyChange(state =>
        state && state.submittedAt === null ? {...state, submittedAt: Date.now()} : state);
      if (!current && form.isConnected) control.disabled = false;
    }, "allen-button");

    confirmActions.append(submit, button("返回答题", () => {
      confirmPanel.hidden = true;
      prepare.focus();
    }));
    confirmPanel.append(confirmTitle, confirmText, confirmActions);
    const end = element("div", "allen-button-row practice-actions");
    end.append(prepare);
    panel.append(bar, form, end, confirmPanel, message);
    body.replaceChildren(panel);

    const jumps = fields.map((view, index) => {
      const key = button(String(index + 1), () => {
        view.card.focus({preventScroll: true});
        view.card.scrollIntoView({block: "start"});
      }, "practice-step quiz-jump");
      picks.append(key);
      return key;
    });

    function refresh(current) {
      const grade = gradeAttempt(set, current);
      progress.textContent = "已作答 " + grade.answered + " / " + set.questions.length + " 题";
      jumps.forEach((jump, index) => {
        const {question, status} = grade.entries[index];
        const marked = current.marked.includes(question.id);
        jump.dataset.filled = String(status === "correct" || status === "incorrect");
        jump.dataset.marked = String(marked);
        const label = status === "blank" || status === "invalid" ? names[status] : "已作答";
        jump.setAttribute("aria-label", "第 " + (index + 1) + " 题 · " + label + (marked ? " · 已标记" : ""));
      });
      const missing = set.questions.length - grade.answered;
      const invalid = grade.entries.filter(item => item.status === "invalid").length;
      confirmText.textContent = (missing ? "有 " + missing + " 道题尚未有效作答。" : "所有题目都已作答。")
        + (invalid ? "其中 " + invalid + " 道的数值格式需要检查。" : "")
        + (current.marked.length ? "标记回看的题有 " + current.marked.length + " 道。" : "")
        + "确认后即可查看解析。";
    }

    async function safelyChange(operation) {
      try {
        const current = await change(set, operation);
        if (form.isConnected) {
          if (!current || current.submittedAt !== null) showRoute(true);
          else refresh(current);
        }
        return current;
      } catch {
        message.textContent = "本次操作暂时无法完成，请重试。";
        return null;
      }
    }

    for (const [index, field] of fields.entries()) {
      field.card.addEventListener("input", () => {
        const question = set.questions[index];
        const answer = field.value();
        const flagged = field.mark.checked;
        safelyChange(current => {
          if (!current || current.submittedAt !== null) return current;
          const answers = {...current.answers};
          if (answer === undefined) delete answers[question.id];
          else answers[question.id] = answer;
          const marked = current.marked.filter(id => id !== question.id);
          if (flagged) marked.push(question.id);
          return {...current, answers, marked};
        });
      });
    }
    refresh(attempt);
    if (attempt.deadline === null) {
      clock.textContent = "不限时";
      return;
    }
    let expiring = false;
    const tick = () => {
      const left = Math.max(0, attempt.deadline - Date.now());
      clock.textContent = "剩余 " + clockText(left);
      if (left === 0 && !expiring) {
        expiring = true;
        safelyChange(state => state).then(current => { if (!current) expiring = false; });
      }
    };
    tick();
    timer = window.setInterval(tick, 250);
  }

  function showResults(set, attempt) {
    const grade = gradeAttempt(set, attempt);
    const panel = element("article", "practice-panel quiz-scores");
    panel.append(element("h2", "", "自测结果"));
    const measures = element("div", "practice-measures");
    for (const [label, value] of [["答对", grade.correct + " / " + set.questions.length],
      ["有效作答", grade.answered], ["待巩固", grade.review.length]]) {
      const measure = element("div");
      measure.append(element("strong", "", String(value)), element("span", "", label));
      measures.append(measure);
    }
    panel.append(measures);
    if (attempt.deadline !== null && attempt.submittedAt >= attempt.deadline) {
      panel.append(element("p", "", "计时结束，已自动交卷。"));
    }
    const actions = element("div", "allen-button-row practice-actions");
    const status = element("p", "practice-status");
    status.setAttribute("role", "status");
    if (grade.review.length) {
      actions.append(button("将待巩固题加入错题本", async control => {
        control.disabled = true;
        try {
          const added = await saveMistakes(set, grade.review);
          status.textContent = added ? "已安排 " + added + " 道题明天复做。" : "这些题已在错题本里。";
        } catch {
          control.disabled = false;
          status.textContent = "当前浏览器暂时无法保存错题。";
        }
      }, "allen-button"));
    }
    if (set.written) actions.append(link("练同专题书面题", page.dataset.writtenUrl + "#" + set.written));
    actions.append(link("查看错题本", page.dataset.notebookUrl),
      link("寻找官方真题", new URL(set.papers.slice(1), new URL(page.dataset.siteRoot, location.href)).href),
      button("再测一遍", async control => {
        control.disabled = true;
        try {
          await change(set, () => null);
          if (panel.isConnected) showRoute(true);
        } catch {
          control.disabled = false;
          status.textContent = "暂时无法重新开始，请重试。";
        }
      }));
    panel.append(actions, status);
    const list = element("div", "quiz-form");
    grade.entries.forEach(({question, status}, index) => {
      const details = element("details", "revision-card quiz-result");
      const summary = element("summary");
      summary.append(element("strong", "", "第 " + (index + 1) + " 题 · " + question.skill),
        element("small", "", names[status]));
      const view = questionCard(question, index, attempt);
      for (const control of view.card.querySelectorAll("input")) control.disabled = true;
      view.card.querySelector("h2").remove();
      view.card.append(solution(set, question, status, attempt.answers[question.id]));
      if (status !== "correct") details.open = true;
      details.append(summary, view.card);
      list.append(details);
    });
    body.replaceChildren(panel, list);
  }

  function showReplay(set, question) {
    const view = questionCard(question, set.questions.indexOf(question), null);
    const panel = element("div", "quiz-form");
    const form = element("form");
    const status = element("p", "practice-status");
    status.setAttribute("role", "status");
    const submit = element("button", "allen-button", "核对复做答案");
    submit.type = "submit";
    form.append(view.card, submit, status);
    panel.append(form);
    body.replaceChildren(panel);
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const answer = view.value();
      const result = quizStatus(question, answer);
      if (result === "blank" || result === "invalid") {
        status.textContent = "请先填写有效答案。";
        view.field.focus();
        return;
      }
      submit.disabled = true;
      for (const control of view.card.querySelectorAll("input")) control.disabled = true;
      view.card.append(solution(set, question, result, answer));
      try { status.textContent = await updateReplay(set, question, result === "correct"); }
      catch { status.textContent = "答案已核对，当前浏览器暂时无法更新复习日期。"; }
    });
  }

  function showRoute(focus = false) {
    window.clearInterval(timer);
    activeSet = undefined;
    activeForm = undefined;
    for (const dispose of disposePlots) dispose();
    disposePlots = [];
    const [mode, id, questionId] = location.hash.slice(1).split("/");
    const set = sets.get(id);
    const question = mode === "review" ? set?.questions.find(item => item.id === questionId) : undefined;
    const show = set && (mode === "take" || question);
    catalog.hidden = Boolean(show);
    stage.hidden = !show;
    $("[data-quiz-invalid]").hidden = !["take", "review"].includes(mode) || Boolean(show);
    if (!show) {
      refreshCatalog();
      if (focus) catalog.scrollIntoView();
      return;
    }
    activeSet = set;
    back.textContent = question ? "返回错题本" : "返回自测目录";
    back.href = question ? page.dataset.notebookUrl : "#sets";
    title.textContent = question ? "错题复做 · " + set.title : set.title;
    $("[data-quiz-course]").textContent = set.course;
    if (question) showReplay(set, question);
    else {
      const attempt = load(set);
      if (!attempt) showStart(set);
      else if (attempt.submittedAt === null) showAttempt(set, attempt);
      else showResults(set, attempt);
    }
    if (focus) title.focus();
  }

  window.addEventListener("hashchange", () => showRoute(true));
  window.addEventListener("storage", event => {
    if (!event.key || !event.key.startsWith("allen-self-test-v1-")) return;
    if (!catalog.hidden) refreshCatalog();
    else if (activeForm && activeSet && event.key === quizStorageKey(activeSet.id)) {
      const current = load(activeSet);
      if (!current || current.submittedAt !== null) showRoute();
    }
  });
  showRoute(Boolean(location.hash));
}

const root = document.querySelector("[data-quiz-page]");
if (root) startQuiz(root);
