import {checkinKey, makeSprint, mergeCheckins, readCheckins} from "./exam-plan.mjs";
import {changeStored, readLocal} from "./learning-progress.mjs?v=2";
import {copyTaskText} from "./task-state.mjs?v=1";

const labels = {routine:"日常复习", foundation:"巩固基础", sprint:"考前冲刺", light:"轻量复盘", exam:"考试当天"};

function node(tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}

export function sprintPanel(root, topics, openPractice, mockBase, openTopic, refresh) {
  const $ = selector => root.querySelector(selector);
  const course = $("[data-sprint-course]");
  const list = $("[data-sprint-steps]");
  const status = $("[data-sprint-status]");
  const mock = $("[data-sprint-mock]");
  const graph = $("[data-sprint-graph]");
  const badge = $("[data-sprint-badges]");
  const check = $("[data-sprint-check]");
  const preview = $("[data-sprint-share-text]");
  const prerequisites = JSON.parse($("[data-sprint-paths]").textContent);
  const names = new Map(topics.map(topic=>[topic.id,topic.title]));
  const invite = new URL(root.dataset.siteRoot,location.href);
  const studyURL = new URL("study/",invite).href;
  let daily = "", state;
  course.addEventListener("change",()=>render(state));
  $("[data-sprint-invite]").addEventListener("click",async ()=>{
    const invitation = "一起做 Allen 智学练习：" + studyURL;
    if (await copyTaskText(invitation)) status.textContent = "已复制公开学习台链接。";
    else window.prompt("复制公开学习台链接",invitation);
  });
  const share = $("[data-sprint-share]");
  share.addEventListener("click", () => {
    preview.hidden = false;
    preview.focus();
    preview.select();
  });
  $("[data-sprint-copy]").addEventListener("click", async () => {
    if (await copyTaskText(preview.value)) status.textContent = "已复制汇总文本。";
    else {preview.hidden = false; preview.focus(); preview.select();}
  });
  check.addEventListener("click", async () => {
    check.disabled = true;
    try {
      await changeStored(checkinKey, [], old=>mergeCheckins(readCheckins(old),[daily]));
      status.textContent = "今日已打卡。";
      refresh();
    } catch {
      check.disabled = false;
      status.textContent = "这次打卡没有保存，请检查站点存储。";
    }
  });

  function render(value) {
    state = value;
    if (!state) return;
    const {exam,today,diagnosis,attempts,byCourse} = value;
    daily = today;
    const data = makeSprint(diagnosis,{exam,today,course:course.value,loggedToday:course.value
      ? byCourse.get(course.value) ?? 0 : attempts});
    $("[data-sprint-phase]").textContent = labels[data.phase] + (Number.isFinite(data.days) && data.days > 0 ? " · 距考试 " + data.days + " 天" : "")
      + " · 该范围到期错题 " + data.due + " 道";
    list.replaceChildren();
    for (const task of data.tasks) {
      const element = node("li","");
      const link = node("a",task.title);
      link.href = openPractice(task.route);
      element.append(link,node("span"," · "+task.why));
      list.append(element);
    }
    if (!data.tasks.length) list.append(node("li", data.remaining ? "这个范围暂无需要优先练习的题。" : "已完成今日建议题量。还可按需复习。"));
    const target = new URL(mockBase,location.href);
    target.searchParams.set("mode","exam");
    if (course.value) target.searchParams.set("course",course.value);
    mock.hidden = !data.mock;
    mock.href = target.href;
    let recorded = [];
    try {recorded = readCheckins(readLocal(checkinKey,[]));}
    catch {status.textContent = "本机打卡数据无法读取，原记录已保留。";}
    check.disabled = !attempts || recorded.includes(today);
    check.textContent = recorded.includes(today) ? "今日已打卡" : "记录今日打卡";
    const recent = recorded.filter(day=>day <= today);
    const achievements = recent.length >= 7 ? "完成 7 天打卡" : recent.length ? "首次打卡" : "提交一道练习或完成小测后可打卡";
    badge.textContent = "学习成就 · " + achievements + (recent.length ? " · 近 120 条记录中共 " + recent.length + " 天" : "");
    preview.value = ["Allen 智学 · 学习进展", "今日在站内完成 " + attempts + " 次作答。", "已记录 " + recent.length + " 天学习打卡。",
      "还有 " + data.due + " 道到期错题。"].join("\n");
    graph.replaceChildren();
    const groups = new Map();
    for (const topic of topics.filter(item=>!course.value || item.course === course.value)) {
      if (!groups.has(topic.course)) groups.set(topic.course,[]);
      groups.get(topic.course).push(topic);
    }
    for (const [name,items] of groups) {
      const line = node("li","");
      const section = node("details","");
      section.open = !!course.value;
      section.append(node("summary",name + " · " + items.length + " 个专题"));
      const children = node("ul","");
      for (const item of items) {
        const element = node("li","");
        const link = node("a",item.title);
        link.href = openTopic(item.id);
        element.append(link);
        const earlier = (prerequisites[item.id] ?? []).filter(id=>names.has(id));
        if (earlier.length) {
          element.append(node("span"," · 建议先练 "));
          earlier.forEach((id,i)=>{
            const step = node("a",names.get(id));
            step.href = openTopic(id);
            if (i) element.append(document.createTextNode("、"));
            element.append(step);
          });
        }
        children.append(element);
      }
      section.append(children);
      line.append(section);
      graph.append(line);
    }
  }
  return render;
}
