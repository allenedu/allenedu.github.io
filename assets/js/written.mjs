import {setFormulaText} from "./math-fragments.mjs?v=1";
import {mountPracticePlot} from "./practice-plot.mjs?v=1";
import {dateKey, isDue, newReview, readReviews, reviewResult, reviewStorageKey, withReviewLock} from "./study-state.mjs?v=2";
import {readWritten, writtenDraftLimit, writtenKey, writtenReport, writtenReviewId} from "./written-state.mjs?v=1";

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

function anchor(text, href, className = "allen-text-link") {
  const link = element("a", className, text);
  link.href = href;
  return link;
}

function paragraph(source, lang) {
  const node = element("p");
  if (lang) node.lang = lang;
  setFormulaText(node, source);
  return node;
}

const reviews = () => readReviews(JSON.parse(localStorage.getItem(reviewStorageKey) || "[]"));

function saveReview(exercise, report) {
  return withReviewLock(() => {
    const entries = reviews();
    const id = writtenReviewId(exercise.id);
    const index = entries.findIndex(entry => entry.id === id);
    if (entries[index]?.next) return "这道题已在错题本里，下次复做日期为 " + entries[index].next + "。";
    const fields = {
      title: "书面题 · " + exercise.title,
      subject: exercise.subject,
      reason: "steps",
      note: "下次复做时检查这些步骤。\n" + report.needs.flatMap(item => item.missed.map(mark => mark.label)).join("、") + "。",
      source: {topic: "written", question: exercise.id}
    };
    const entry = index < 0 ? newReview(fields, id) : {...reviewResult(entries[index], false), note: fields.note};
    if (index < 0) entries.push(entry);
    else entries[index] = entry;
    localStorage.setItem(reviewStorageKey, JSON.stringify(entries));
    return "已加入错题本，安排明天独立复做。";
  });
}

function saveRedo(exercise, passed, hintUsed) {
  return withReviewLock(() => {
    const entries = reviews();
    const index = entries.findIndex(entry => entry.id === writtenReviewId(exercise.id));
    if (index < 0) return "这次自评已完成。";
    const entry = entries[index];
    if (entry.next === null) return "这道题已标为掌握。";
    if (!isDue(entry, dateKey())) return "计划复做日期为 " + entry.next + "。";
    const next = reviewResult(entry, passed && !hintUsed);
    entries[index] = next;
    localStorage.setItem(reviewStorageKey, JSON.stringify(entries));
    if (next.next === null) return "已完成间隔复习，标为掌握。";
    if (hintUsed) return "本次查看了提示，已安排在 " + next.next + " 再独立复做。";
    return "下次复做日期已更新为 " + next.next + "。";
  });
}

function startWritten(root) {
  const $ = selector => root.querySelector(selector);
  const catalog = $("[data-written-catalog]");
  const session = $("[data-written-session]");
  const workspace = $("[data-written-workspace]");
  const back = $("[data-written-back]");
  const title = $("[data-written-title]");
  const notice = $("[data-written-storage]");
  const exercises = new Map(JSON.parse($("[data-written-bank]").textContent).map(exercise => [exercise.id, exercise]));
  const memory = new Map();
  const cards = [...catalog.querySelectorAll("[data-written-card]")];
  const filters = [...catalog.querySelectorAll("button[data-subject]")];
  let disposePlot;
  let persistent = true;

  function storageUnavailable() {
    persistent = false;
    notice.hidden = false;
  }

  function load(exercise) {
    if (persistent) {
      let raw;
      try { raw = localStorage.getItem(writtenKey(exercise.id)); }
      catch { storageUnavailable(); }
      if (persistent) {
        try { memory.set(exercise.id, readWritten(exercise, JSON.parse(raw))); }
        catch { memory.set(exercise.id, readWritten(exercise, null)); }
      }
    }
    return memory.get(exercise.id) ?? readWritten(exercise, null);
  }

  function save(exercise, patch) {
    const state = readWritten(exercise, {...load(exercise), ...patch});
    memory.set(exercise.id, state);
    if (persistent) {
      try { localStorage.setItem(writtenKey(exercise.id), JSON.stringify(state)); }
      catch { storageUnavailable(); }
    }
    return state;
  }

  function refreshCatalog() {
    let completed = 0;
    for (const card of cards) {
      const exercise = exercises.get(card.dataset.writtenCard);
      const state = load(exercise);
      const {score, total} = writtenReport(exercise, state.selected);
      const resume = state.assessed ? "查看自评" : state.draft || state.revealed || state.selected.length ? "继续解题" : "开始解题";
      completed += Number(state.assessed);
      const jump = card.querySelector("[data-written-start]");
      jump.textContent = resume;
      jump.setAttribute("aria-label", resume + " " + exercise.title);
      card.querySelector("[data-written-progress]").textContent = state.assessed
        ? "自评 " + score + " / " + total + " 分"
        : exercise.parts.length + " 小问 · " + total + " 分";
    }
    $("[data-written-completed]").textContent = completed + " / " + exercises.size;
  }

  function buildQuestion(exercise, onHint) {
    const question = element("article", "practice-panel written-question");
    question.append(element("h2", "", "题目"), paragraph(exercise.en, "en"));

    const translation = element("details", "practice-disclosure");
    const translations = element("div", "written-translation");
    translations.append(paragraph(exercise.zh));
    for (const part of exercise.parts) translations.append(paragraph("(" + part.id + ") " + part.zh));
    translation.append(element("summary", "", "查看中文题意"), translations);
    question.append(translation);

    if (exercise.graph) {
      const plot = element("div");
      question.append(plot);
      // Canvas sizing uses the attached layout.
      queueMicrotask(() => {
        if (plot.isConnected) disposePlot = mountPracticePlot(plot, exercise.graph, setFormulaText);
      });
    }

    const parts = element("ol", "written-parts");
    for (const part of exercise.parts) {
      const item = element("li");
      const heading = element("h3", "written-part-title");
      heading.append(element("span", "", "(" + part.id + ")"), element("span", "written-points", part.marks.length + " 分"));
      const hint = element("details", "practice-disclosure");
      hint.append(element("summary", "", "卡住时看提示"), paragraph(part.hint));
      hint.addEventListener("toggle", () => { if (hint.open) onHint(); });
      item.append(heading, paragraph(part.en, "en"), hint);
      parts.append(item);
    }
    question.append(parts);
    return question;
  }

  function showExercise(exercise, replaying) {
    let state = replaying ? readWritten(exercise, null) : load(exercise);
    let hintUsed = false;
    const update = patch => {
      state = replaying ? readWritten(exercise, {...state, ...patch}) : save(exercise, patch);
    };

    const question = buildQuestion(exercise, () => { hintUsed = true; });
    const journal = element("div", "written-journal");
    const work = element("section", "practice-panel written-draft");
    work.append(element("h2", "", "先独立作答"));
    const label = element("label", "", "草稿区（选填）");
    const draft = element("textarea");
    draft.id = "written-draft";
    draft.rows = 7;
    draft.maxLength = writtenDraftLimit;
    draft.value = state.draft;
    label.htmlFor = draft.id;
    draft.addEventListener("input", () => update({draft: draft.value}));
    work.append(element("p", "written-help", replaying
      ? "也可以在纸上作答。完成自评后，到期错题的复习计划会更新。"
      : "可以在纸上作答，也可以在下方记录过程。草稿和自评保存在当前浏览器。"), label, draft);

    const grade = element("section", "practice-panel written-grade");
    const gradeTitle = element("h2", "", "对照评分点");
    gradeTitle.tabIndex = -1;
    const count = element("p", "written-score");
    count.setAttribute("role", "status");
    grade.append(gradeTitle, element("p", "written-help", "每个评分点下都有英文示范。勾选自己已经写对的步骤，每步 1 分。"), count);

    const reportBox = element("section", "practice-panel written-report");
    const reportStatus = element("p", "practice-status");
    reportStatus.setAttribute("role", "status");

    function showReport(focus = false) {
      reportBox.hidden = !state.assessed;
      if (reportBox.hidden) return;
      const report = writtenReport(exercise, state.selected);
      const heading = element("h2", "", "自评结果");
      heading.tabIndex = -1;
      const score = element("p", "written-result-score", report.score + " / " + report.total + " 分");
      const actions = element("div", "allen-button-row practice-actions");
      const pieces = [heading, score];

      if (report.needs.length) {
        pieces.push(element("p", "written-help", "从下面漏掉的步骤开始补练。"));
        const list = element("ul", "written-plan");
        for (const {part, missed} of report.needs) {
          const item = element("li");
          const href = new URL(part.fix.url.slice(1), new URL(root.dataset.siteRoot, location.href)).href;
          item.append(element("p", "", "(" + part.id + ") " + missed.map(mark => mark.label).join("、")),
            anchor(part.fix.label, href));
          list.append(item);
        }
        pieces.push(list);
        if (!replaying) actions.append(button("将本题加入错题本", async control => {
          control.disabled = true;
          try { reportStatus.textContent = await saveReview(exercise, report); }
          catch { control.disabled = false; reportStatus.textContent = "当前浏览器暂时无法保存错题。"; }
        }, "allen-button"));
      } else pieces.push(element("p", "written-help", "这道题的每个评分点都已达标。"));

      actions.append(anchor("查看错题本", root.dataset.reviewUrl), anchor("再选一道题", "#topics"));
      reportBox.replaceChildren(...pieces, actions, reportStatus);
      if (focus) heading.focus();
    }

    const checkboxes = new Map();
    for (const part of exercise.parts) {
      const group = element("fieldset", "written-mark-group");
      group.append(element("legend", "", "(" + part.id + ") · " + part.marks.length + " 分"));
      for (const mark of part.marks) {
        const row = element("div", "written-mark");
        const label = element("label");
        const choice = element("input");
        choice.type = "checkbox";
        choice.checked = state.selected.includes(mark.id);
        const criterion = element("span");
        setFormulaText(criterion, mark.criterion);
        label.append(choice, criterion);
        const model = paragraph(mark.model, "en");
        model.className = "written-model";
        row.append(label, model);
        group.append(row);
        checkboxes.set(mark.id, choice);
      }
      grade.append(group);
    }

    const actions = element("div", "allen-button-row practice-actions");
    const complete = button("完成自评", async control => {
      update({assessed: true});
      reportStatus.textContent = "";
      showReport(true);
      if (!replaying) return;
      control.disabled = true;
      try {
        const report = writtenReport(exercise, state.selected);
        reportStatus.textContent = await saveRedo(exercise, report.score === report.total, hintUsed);
      } catch { reportStatus.textContent = "自评已完成，当前浏览器暂时无法更新复习计划。"; }
      finally { control.disabled = false; }
    }, "allen-button");
    actions.append(complete);
    grade.append(actions);

    function countMarks() {
      const current = writtenReport(exercise, state.selected);
      count.textContent = "已勾选 " + current.score + " / " + current.total + " 分";
    }

    grade.addEventListener("change", () => {
      const selected = [...checkboxes].filter(([, choice]) => choice.checked).map(([id]) => id);
      update({selected, assessed: false});
      countMarks();
      showReport();
    });

    const reveal = button("", () => {
      update({revealed: !state.revealed});
      showGrading();
      if (state.revealed) gradeTitle.focus();
    }, "allen-button");
    reveal.setAttribute("aria-controls", "written-scoring");
    grade.id = "written-scoring";
    const draftActions = element("div", "written-draft-actions");
    draftActions.append(reveal);
    work.append(draftActions);

    function showGrading() {
      reveal.textContent = state.revealed ? "收起评分步骤" : "展开评分步骤";
      reveal.setAttribute("aria-expanded", String(state.revealed));
      grade.hidden = !state.revealed;
      countMarks();
      showReport();
    }

    journal.append(work, grade, reportBox);
    workspace.replaceChildren(question, journal);
    showGrading();
  }

  function route(focus = false) {
    disposePlot?.();
    disposePlot = undefined;
    const hash = location.hash.slice(1);
    const replaying = hash.startsWith("redo/");
    const id = replaying ? hash.slice(5) : hash;
    const exercise = exercises.get(id);
    catalog.hidden = Boolean(exercise);
    session.hidden = !exercise;
    $("[data-written-invalid]").hidden = Boolean(exercise) || !hash || hash === "topics";
    if (!exercise) {
      workspace.replaceChildren();
      refreshCatalog();
      if (focus) catalog.scrollIntoView({block: "start"});
      return;
    }
    back.textContent = replaying ? "返回错题本" : "返回题目目录";
    back.href = replaying ? root.dataset.reviewUrl : "#topics";
    $("[data-written-course]").textContent = exercise.course;
    title.textContent = replaying ? "复做 · " + exercise.title : exercise.title;
    showExercise(exercise, replaying);
    if (focus) title.focus();
  }

  for (const control of filters) control.addEventListener("click", () => {
    for (const item of filters) item.setAttribute("aria-pressed", String(item === control));
    for (const card of cards) card.hidden = Boolean(control.dataset.subject) && card.dataset.subject !== control.dataset.subject;
  });
  $("[data-written-filters]").hidden = false;
  window.addEventListener("hashchange", () => route(true));
  window.addEventListener("storage", event => {
    if (!catalog.hidden && (!event.key || event.key.startsWith("allen-written-v1-"))) refreshCatalog();
  });
  route(Boolean(location.hash));
}

const root = document.querySelector("[data-written]");
if (root) startWritten(root);
