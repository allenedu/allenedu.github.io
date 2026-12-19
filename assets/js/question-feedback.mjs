import {changeStored, readLocal} from "./learning-progress.mjs?v=2";
import {dateKey} from "./study-state.mjs?v=2";

const key = "allen-content-feedback-v1";
const types = {"wording":"题意或排版","answer":"答案或解析","image":"公式或题图","source":"来源链接"};
const states = {"open":"待核对","checked":"核对中","closed":"已处理"};
const idPattern = /^[a-zA-Z0-9-]{1,48}$/;
const object = value => value !== null && typeof value === "object" && !Array.isArray(value);

export function parseQuestionFeedback(value, index) {
  if (!object(value) || value.format !== "allen-question-feedback" || value.version !== 1 ||
    typeof value.id !== "string" || !idPattern.test(value.id) || !index.has(value.ref) ||
    typeof value.release !== "string" || !/^[a-zA-Z0-9.-]{1,64}$/.test(value.release) ||
    !Object.hasOwn(types,value.type) || typeof value.note !== "string" || !value.note.trim() || value.note.length>360) {
    throw new Error("请选择本站导出的题目反馈，且题号须仍在题库中。");
  }
  const {id,ref,release,type,note} = value;
  return {format:value.format,version:1,id,ref,release,type,note:note.trim()};
}

function download(name,data) {
  const objectURL = URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
  const anchor = document.createElement("a");
  anchor.href = objectURL;
  anchor.download = name;
  anchor.click();
  setTimeout(()=>URL.revokeObjectURL(objectURL),1000);
}

export function mountQuestionFeedback(page,index) {
  const widget=page.querySelector("[data-feedback-queue]");
  const input=widget.querySelector("input");
  const notice=widget.querySelector("[role=status]");
  const list=widget.querySelector("ul");
  const records=()=>readLocal(key,[]);
  const change=edit=>changeStored(key,[],edit);
  const discard=widget.querySelector("button");
  function refresh() {
    list.replaceChildren();
    try {
      for (const row of records()) {
        const ticket=parseQuestionFeedback(row.ticket,index);
        const status=document.createElement("select");
        status.setAttribute("aria-label",ticket.id+" 的核对状态");
        for (const [value,label] of Object.entries(states)) status.add(new Option(label,value));
        status.value=Object.hasOwn(states,row.status) ? row.status : "open";
        status.addEventListener("change",async()=>{
          const next=status.value;
          const before=row.status;
          status.disabled=true;
          try {
            await change(old=>old.map(item=>item.ticket.id===ticket.id ? {...item,status:next}:item));
            notice.textContent="状态已保存，可把编号附在批量审核记录里。";
            refresh();
          } catch {status.value=before;notice.textContent="无法保存状态，原记录已保留。";}
          finally {status.disabled=false;}
        });
        const item=document.createElement("li");
        const text=document.createElement("span");
        text.textContent=ticket.ref+" · "+types[ticket.type]+" · "+ticket.note+"（"+ticket.id+"，题库 "+ticket.release+"）";
        item.append(text,status);
        list.append(item);
      }
      if (!list.children.length) {
        const empty=document.createElement("li");
        empty.textContent="本机还没有题目反馈。";
        list.append(empty);
      }
    } catch {notice.textContent="本机反馈无法读取，原记录已保留。";}
  }
  input.addEventListener("change",async()=>{
    const file=input.files[0];
    input.value="";
    if (!file) return;
    try {
      if (file.size>8192) throw new Error("反馈文件超过 8 KB。");
      const ticket=parseQuestionFeedback(JSON.parse(await file.text()),index);
      let repeated=false;
      await change(old=>{
        if (old.some(row=>row.ticket.id===ticket.id)) {repeated=true;return old;}
        if (old.length>=100) throw new Error("本机已有 100 条反馈。请先导出清单并清理已处理反馈。");
        return [{ticket,status:"open"},...old];
      });
      notice.textContent=repeated ? "这条反馈已在本机，保留原状态。" : "反馈已登记，待核对。";
      refresh();
    } catch (error) {notice.textContent=error.message;}
  });
  discard.addEventListener("click",async()=> {
    if (!confirm("清理已处理反馈？可以先导出处理清单。")) return;
    try {await change(old=>old.filter(row=>row.status!=="closed"));refresh();notice.textContent="已清理处理完的反馈。";}
    catch {notice.textContent="清理失败，原记录已保留。";}
  });
  widget.querySelector("[data-feedback-export]").addEventListener("click",()=>{
    try {download("allen-feedback-log-"+dateKey()+".json",{format:"allen-feedback-log",version:1,records:records()});}
    catch {notice.textContent="无法导出反馈清单。";}
  });
  refresh();
  widget.hidden=false;
}

export function feedbackForm(reference, release) {
  const details=document.createElement("details");
  details.className="practice-disclosure";
  const summary=document.createElement("summary");
  summary.textContent="生成题目反馈文件";
  const box=document.createElement("form");
  const type=document.createElement("select");
  for (const [value,label] of Object.entries(types)) type.add(new Option(label,value));
  const reason=document.createElement("label");
  reason.textContent="反馈类别";
  reason.append(type);
  const field=document.createElement("label");
  field.textContent="说明（请勿填写个人信息）";
  const notes=document.createElement("textarea");
  notes.required=true;
  notes.maxLength=360;
  notes.rows=3;
  const make=document.createElement("button");
  make.className="study-minor";
  make.textContent="下载反馈 JSON";
  const status=document.createElement("p");
  status.setAttribute("role","status");
  field.append(notes);
  box.append(reason,field,make,status);
  details.append(summary,box);
  box.addEventListener("submit",event=>{
    event.preventDefault();
    if (!notes.value.trim()) {status.textContent="请先填写问题。";return;}
    const id=crypto.randomUUID();
    download("allen-question-feedback-"+id+".json",{format:"allen-question-feedback",version:1,id,ref:reference,
      release,type:type.value,note:notes.value.trim()});
    status.textContent="已生成反馈文件，请自行交给维护者。";
  });
  return details;
}
