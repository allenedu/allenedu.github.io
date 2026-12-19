import {batchLimit, prepareBatch, questionFormulas, revisionsFor} from "./catalog-audit.mjs";
import {requestMath} from "./math-renderer.mjs?v=study2";
import {dateKey} from "./study-state.mjs?v=2";

function download(name, data) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2) + "\n"], {type:"application/json"}));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function verifyImage(image, root, files) {
  const local = files.get(image.src.split("/").at(-1));
  const address = local ? URL.createObjectURL(local) : new URL(image.src.slice(1),root).href;
  try {
    const element = new Image();
    element.src = address;
    await element.decode();
    if (element.naturalWidth !== image.width || element.naturalHeight !== image.height) {
      throw new Error(image.src + " 的实际宽高与记录不符。");
    }
  } catch (error) {
    if (error instanceof DOMException) throw new Error(image.src + " 无法打开。请提供题图库文件或同名本地图片。");
    throw error;
  } finally {
    if (local) URL.revokeObjectURL(address);
  }
}

export async function verifyFormulas(questions) {
  const formulas = [...new Set(questions.flatMap(questionFormulas))];
  if (!formulas.length) return 0;
  const renderer = await requestMath();
  if (!renderer) throw new Error("公式渲染器无法读取。");
  for (const formula of formulas) {
    let result;
    try {result = renderer.tex2svg(formula);}
    catch {throw new Error("公式渲染失败：" + formula.slice(0,100));}
    if (!result.querySelector("mjx-container svg,svg") ||
      result.querySelector('[data-mml-node="merror"], [data-mjx-error], [data-mml-node="mtext"][fill="red"]')) {
      throw new Error("公式渲染失败：" + formula.slice(0,100));
    }
  }
  return formulas.length;
}

export function mountCatalogReview(page, topics) {
  const form = page.querySelector("[data-batch-form]");
  const status = page.querySelector("[data-batch-status]");
  const exportCatalog = page.querySelector("[data-batch-catalog]");
  const exportLog = page.querySelector("[data-batch-log]");
  const template = page.querySelector("[data-batch-template]");
  const importImages = form.elements.images;
  const root = new URL(page.dataset.siteRoot, location.href);
  const release = page.dataset.release;
  let prepared = null;
  let ticket = 0;

  template.addEventListener("click", () => {
    const [topic] = topics;
    const question = topic.questions[0];
    download("allen-catalog-changes.json", {format:"allen-catalog-changes",version:1,baseVersion:release,
      items:[{topic:topic.id,operation:"edit",note:"请填写实际修改缘由",question}]});
  });

  function reset() {
    ticket++;
    prepared = null;
    exportCatalog.disabled = true;
    exportLog.disabled = true;
    status.textContent = "";
  }

  form.addEventListener("input", reset);
  form.addEventListener("submit", async event => {
    event.preventDefault();
    reset();
    const current = ticket;
    const file = form.elements.changes.files[0];
    status.textContent = "正在检查题面、评分与公式。";
    try {
      if (!file || file.size > batchLimit) throw new Error("请选择 512 KB 内的批量变更 JSON。");
      const files = [...importImages.files];
      if (files.length > 50 || files.reduce((sum,img)=>sum+img.size,0)>20000000 ||
        new Set(files.map(img=>img.name)).size !== files.length) throw new Error("可选图片最多 50 张、合计 20 MB，文件名须互不相同。");
      const temporary = new Map(files.map(img=>[img.name,img]));
      const candidate = prepareBatch(topics, JSON.parse(await file.text()), release, dateKey());
      const formulas = await verifyFormulas(candidate.changed);
      for (const entry of candidate.changed) {
        if (entry.image) await verifyImage(entry.image,root,temporary);
      }
      const log = await revisionsFor(candidate.log,topics,candidate.topics);
      if (current !== ticket) return;
      prepared = {...candidate,log};
      exportCatalog.disabled = false;
      exportLog.disabled = false;
      status.textContent = "已核对 " + candidate.changed.length + " 道题、" + formulas +
        " 个公式。请下载题库与审核清单，交维护者复核后提交。";
    } catch (error) {
      if (current === ticket) status.textContent = error instanceof SyntaxError ? "JSON 格式不正确。" : error.message;
    }
  });
  exportCatalog.addEventListener("click", () => {
    if (prepared) download("practice-reviewed.json",prepared.topics);
  });
  exportLog.addEventListener("click", () => {
    if (prepared) download("content-review-log.json",prepared.log);
  });
  form.hidden = false;
}
