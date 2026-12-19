import {mountQuestionImage} from "./catalog-content.mjs";
import {mountPracticePlot} from "./practice-plot.mjs?v=1";
import {appendMath} from "./question-math.mjs?v=3";
import {answerStatus, practiceReviewId} from "./practice-state.mjs?v=4";
import {clockText, dateKey, newReview, readReviews, reviewResult, reviewStorageKey, withReviewLock} from "./study-state.mjs?v=2";
import {readLocal, practiceEvidence, sampleRefs, topicProgressPrefix} from "./learning-progress.mjs?v=2";
import {buildExam, examTopics, indexQuestions, makeDiagnosis, selectAdaptive} from "./adaptive-study.mjs?v=3";
import {loadPracticeCatalog} from "./practice-catalog.mjs";
import {changeMock, changeMocks, createMock, loadMocks, mockEvidence, mockKey, scoreMock, submitMock} from "./mock-state.mjs";

const root = document.querySelector("[data-mock-page]");
if (root) void startMock(root);

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function button(label, click, className = "practice-button") {
  const control = element("button", label, className);
  control.type = "button";
  control.addEventListener("click", click);
  return control;
}
function link(label, href) {
  const a = element("a", label, "allen-text-link");
  a.href = href;
  return a;
}

async function startMock(page) {
  const $ = selector => page.querySelector(selector);
  let topics;
  try {topics = await loadPracticeCatalog(page.dataset.catalog);}
  catch {
    const notice = $("[data-mock-status]");
    notice.textContent = "题库暂时无法读取。请刷新页面重试；本机小测记录已保留。";
    notice.hidden = false;
    return;
  }
  const index = indexQuestions(topics);
  const setup = $("[data-mock-setup]");
  const form = $("[data-mock-form]");
  const session = $("[data-mock-session]");
  const questionHost = $("[data-mock-question]");
  const resultHost = $("[data-mock-result]");
  const submit = $("[data-mock-submit]");
  const status = $("[data-mock-status]");
  let book;
  let activeView;
  let clock;
  let plot;

  function showMessage(message) {
    status.hidden = !message;
    status.textContent = message;
  }

  async function save(edit, onSaved, prompt) {
    try {
      book = await changeMocks(topics, edit);
      onSaved(book);
      if (prompt) showMessage(prompt);
      return true;
    } catch {
      showMessage("这次操作未保存。请检查本浏览器的站点存储设置后重试。");
      return false;
    }
  }

  function refresh() {
    try {book = loadMocks(topics);}
    catch {
      showMessage("小测记录无法读取。现有记录已保留，可从学习台导出其他学习数据。");
      return;
    }
    draw();
  }

  function clearStage() {
    clearInterval(clock);
    plot?.();
    plot = undefined;
    activeView = undefined;
  }

  function draw() {
    clearStage();
    const selected = new URLSearchParams(location.hash.slice(1)).get("result");
    const requested = book.papers.find(paper => paper.id === selected && paper.finishedAt !== null);
    const running = book.papers.find(paper => paper.id === book.active);
    resultHost.hidden = !requested;
    setup.hidden = Boolean(running || requested);
    session.hidden = Boolean(!running || requested);
    if (requested) drawResult(requested);
    else if (running) {
      if (Date.now() >= running.deadline) void finish(running, true);
      else drawQuestion(running);
    } else drawHistory();
  }

  function drawHistory() {
    const area = $("[data-mock-history]");
    area.replaceChildren(...book.papers.filter(paper => paper.finishedAt !== null).map(paper => {
      const grade = scoreMock(paper, index);
      const row = element("li");
      row.append(link(new Date(paper.startedAt).toLocaleString("zh-CN", {hour12:false})
        + " · " + grade.score + "/" + grade.total, "#result=" + paper.id));
      return row;
    }));
    if (!area.children.length) area.append(element("li", "完成第一份小测后，这里会显示成绩。", "mock-note"));
  }

  function drawQuestion(paper) {
    activeView = paper.id;
    const ref = paper.refs[paper.position];
    const {topic, question} = index.get(ref);
    const section = element("article", undefined, "practice-panel");
    const heading = element("h2", "第 " + (paper.position + 1) + " 题");
    heading.tabIndex = -1;
    const prompt = element("div", undefined, "practice-prompt");
    prompt.lang = "en";
    appendMath(prompt, question.en);
    const translation = element("details", undefined, "practice-disclosure");
    const translationText = element("p");
    appendMath(translationText, question.zh);
    translation.append(element("summary", "查看中文题意"), translationText);
    const graph = element("div");
    section.append(heading, element("p", topic.course, "practice-course"), prompt, translation, graph);
    mountQuestionImage(graph, question.image, page.dataset.siteRoot);
    const answer = element("fieldset", undefined, "practice-options");
    answer.append(element("legend", question.options ? "选择一个答案" : "填写数值" + (question.unit ? "（" + question.unit + "）" : "")));
    const current = paper.answers[ref];
    if (question.options) {
      for (const [i, option] of question.options.entries()) {
        const label = element("label", undefined, "practice-option");
        const input = element("input");
        input.type = "radio";
        input.name = "mock-choice";
        input.checked = current === i;
        input.addEventListener("change", () => void saveAnswer(paper, ref, i));
        const copy = element("span");
        appendMath(copy, option);
        label.append(input, element("span", "ABCD"[i], "practice-option-letter"), copy);
        answer.append(label);
      }
    } else {
      const input = element("input", undefined, "mock-number");
      input.type = "text";
      input.setAttribute("aria-label", "填写答案");
      input.inputMode = "decimal";
      input.maxLength = 48;
      input.autocomplete = "off";
      input.placeholder = "整数、小数或分数";
      input.value = typeof current === "string" ? current : "";
      input.addEventListener("input", () => void saveAnswer(paper, ref, input.value.trim()));
      answer.append(input);
    }
    section.append(answer);
    section.append(button("清空这题的答案", () => void saveAnswer(paper, ref, undefined, true)));
    const nav = element("div", undefined, "allen-button-row mock-actions");
    for (const [delta, label] of [[-1, "上一题"], [1, "下一题"]]) {
      const control = button(label, () => void go(paper, paper.position + delta));
      control.disabled = !paper.refs[paper.position + delta];
      nav.append(control);
    }
    section.append(nav);
    questionHost.replaceChildren(section);
    if (question.graph) plot = mountPracticePlot(graph, question.graph, appendMath);
    updateGuide(paper);
    const tick = () => {
      const left = Math.max(0, paper.deadline - Date.now());
      $("[data-mock-clock]").textContent = left ? clockText(left) : "时间到";
      if (!left) {
        clearInterval(clock);
        void finish(paper, true);
      }
    };
    clock = setInterval(tick, 250);
    tick();
    heading.focus({preventScroll: true});
  }

  function updateGuide(paper) {
    const grade = scoreMock(paper, index);
    $("[data-mock-progress]").textContent = "已填有效答案 " + grade.answered + " / " + grade.total;
    $("[data-mock-nav]").replaceChildren(...paper.refs.map((ref, i) => {
      const control = button(String(i + 1), () => void go(paper, i), "practice-step");
      const answered = grade.items[i].result !== "unanswered";
      control.dataset.state = answered ? "已做对" : "待作答";
      control.setAttribute("aria-label", "第 " + (i + 1) + " 题 · " + (answered ? "已填写" : "待作答"));
      if (i === paper.position) control.setAttribute("aria-current", "step");
      return control;
    }));
  }

  async function saveAnswer(paper, ref, answer, redraw = false) {
    await save(old => changeMock(old, paper.id, latest => {
      const answers = {...latest.answers};
      if (answer === undefined || answer === "") delete answers[ref];
      else answers[ref] = answer;
      return {...latest, answers};
    }), current => {
      if (!current.active) {openResult(paper.id); return;}
      const saved = current.papers.find(item => item.id === paper.id);
      if (activeView !== paper.id || saved.position !== paper.position) return;
      if (redraw) draw();
      else updateGuide(saved);
    });
  }

  async function go(paper, position) {
    await save(old => changeMock(old, paper.id, latest => ({...latest, position})), current => {
      if (!current.active) openResult(paper.id);
      else draw();
    });
  }

  function openResult(id) {
    if (location.hash !== "#result=" + id) location.hash = "result=" + id;
    draw();
  }

  async function finish(paper, expired = false) {
    await save(old => submitMock(old, paper.id), () => openResult(paper.id),
      expired ? "时间到，已按保存在本浏览器的答案评分。" : "已交卷，成绩已保存。");
  }

  async function sendToReviews(paper, grade, control) {
    control.disabled = true;
    try {
      await withReviewLock(() => {
        const entries = new Map(readReviews(readLocal(reviewStorageKey, [])).map(note => [note.id, note]));
        for (const {topic, question, result} of grade.items) {
          if (result === "correct") continue;
          const id = practiceReviewId(topic, question);
          const old = entries.get(id);
          if (old?.next || (old && old.updatedAt > paper.finishedAt)) continue;
          const fields = {title: (topic.title + " · " + question.skill).slice(0, 100), subject: topic.subject, reason: "other",
            note: question.fix, source: {topic: topic.id, question: question.id}};
          entries.set(id, old ? reviewResult(old, false) : newReview(fields, id));
        }
        localStorage.setItem(reviewStorageKey, JSON.stringify([...entries.values()]));
      });
      showMessage("已核对失分题的错题记录与下次复习日期。");
      control.textContent = "已处理失分题";
    } catch {
      control.disabled = false;
      showMessage("错题本写入失败，可以稍后从这份小测重试。");
    }
  }

  function drawResult(paper) {
    const score = scoreMock(paper, index);
    const result = element("article", undefined, "practice-panel");
    result.append(element("h2", "小测成绩 " + score.score + " / " + score.total),
      element("p", "有效作答 " + score.answered + " / " + score.total + "。未答和答错均计 0 分。"));
    const actions = element("div", undefined, "allen-button-row mock-actions");
    if (score.score < score.total) actions.append(button("将失分题加入错题本", event => void sendToReviews(paper, score, event.currentTarget)));
    actions.append(link("打开错题本", page.dataset.reviewUrl), link("查看薄弱点", page.dataset.hubUrl),
      link("返回组卷与历史", "#history"));
    result.append(actions);
    for (const [i, item] of score.items.entries()) {
      const {question} = item;
      const card = element("details", undefined, "mock-explanation");
      const resultLabel = {correct: "答对", incorrect: "答错", unanswered: "未作答", skipped: "跳过"}[item.result];
      const answer = element("p");
      const correct = question.options ? question.options[question.answer] : "$" + question.answer + "$ " + (question.unit ?? "");
      appendMath(answer, "参考答案 " + correct);
      const answerView = element("p");
      const given = item.result === "unanswered" ? "无有效作答"
        : question.options ? question.options[item.answer] : String(item.answer);
      if (!question.options) answerView.textContent = "我的答案 " + given;
      else appendMath(answerView, "我的答案 " + given);
      const solution = element("p");
      appendMath(solution, question.solution);
      card.append(element("summary", "第 " + (i + 1) + " 题 · " + question.skill + " · " + resultLabel),
        answerView, answer, solution, element("p", question.fix));
      result.append(card);
    }
    resultHost.replaceChildren(result);
  }

  const {subject, course, strategy, count, minutes} = form.elements;
  const query = new URLSearchParams(location.search);
  if (topics.some(topic => topic.course === query.get("course"))) course.value = query.get("course");
  if (query.get("mode") === "exam") strategy.value = "exam";
  const countOptions = [...count.options];
  const offered = () => examTopics(topics, subject.value, course.value);

  function syncCoverage() {
    const selectedSubject = subject.value;
    for (const option of [...course.options].slice(1)) {
      option.disabled = !!selectedSubject && !topics.some(topic => topic.course === option.value && topic.subject === selectedSubject);
    }
    if (course.selectedOptions[0]?.disabled) course.value = "";
    const group = offered();
    const size = group.reduce((total, topic) => total + topic.questions.length, 0);
    for (const option of countOptions) option.disabled = Number(option.value) > size;
    if (count.selectedOptions[0]?.disabled) {
      const option = [...countOptions].reverse().find(option => !option.disabled);
      count.value = option?.value ?? "";
    }
    $("[data-mock-coverage]").textContent = "当前题库有 " + size + " 道可用题，覆盖 " + group.length + " 个专题。"
      + (strategy.value === "exam" ? "试卷先覆盖不同专题，再补充同专题中的薄弱题。" : "");
  }

  for (const control of [subject, course, strategy]) control.addEventListener("change", syncCoverage);
  syncCoverage();

  form.addEventListener("submit", event => {
    event.preventDefault();
    const group = offered();
    const options = new Set(group.map(topic => topic.id));
    const available = [...index].filter(([, row]) => options.has(row.topic.id)).map(([ref]) => ref);
    const size = Number(count.value);
    if (available.length < size) {
      showMessage("所选学科只有 " + available.length + " 道可用题，请减少题数或扩大范围。");
      return;
    }
    let refs;
    try {
      const saved = new Map(topics.map(topic => [topic.id, readLocal(topicProgressPrefix + topic.id, {})]));
      const reviews = readReviews(readLocal(reviewStorageKey, []));
      const rows = makeDiagnosis(group, saved, reviews, [...practiceEvidence(), ...mockEvidence(book, index)], dateKey());
      if (strategy.value === "random") refs = sampleRefs(available, size);
      else if (strategy.value === "exam") refs = buildExam(rows, size);
      else refs = selectAdaptive(rows, size);
    } catch {
      if (strategy.value === "adaptive") {
        showMessage("部分学习记录无法读取。可选择随机组卷继续练习。");
        return;
      }
      refs = strategy.value === "exam" ? buildExam(makeDiagnosis(group, new Map(), []), size) : sampleRefs(available, size);
    }
    const id = globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
    const start = form.querySelector("button[type=submit]");
    start.disabled = true;
    save(old => createMock(old, {id, refs, minutes: Number(minutes.value)}), () => {
      if (location.hash) history.replaceState(history.state, "", location.pathname + location.search);
      draw();
    }, "小测已开始。").finally(() => {start.disabled = false;});
  });
  submit.addEventListener("click", () => {
    const paper = book.papers.find(item => item.id === book.active);
    if (!paper) return;
    const pending = paper.refs.length - scoreMock(paper, index).answered;
    if (pending && !window.confirm("还有 " + pending + " 道题没有有效答案。现在交卷？")) return;
    void finish(paper);
  });
  window.addEventListener("hashchange", draw);
  window.addEventListener("storage", event => {if (event.key === mockKey || event.key === null) refresh();});
  refresh();
}
