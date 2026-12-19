import {dateKey, reasons, subjects} from "./study-state.mjs?v=2";

export function printableReviews(root,picked) {
  const pane = root.querySelector("[data-review-print-sheet]");
  const open = root.querySelector("[data-review-print]");
  const announcement = root.querySelector("[data-review-status]");
  const reset = () => {
    delete root.dataset.printReviews;
    pane.replaceChildren();
    pane.hidden = true;
  };
  window.addEventListener("afterprint",reset);
  open.addEventListener("click",() => {
    const entries = picked();
    if (!entries.length) {announcement.textContent = "当前筛选没有可打印的错题。";return;}
    const element = (tag,text) => {
      const data = document.createElement(tag);
      data.textContent = text;
      return data;
    };
    pane.replaceChildren(element("h1","Allen 智学 · 错题复习单"),element("p",dateKey()+" · 共 "+entries.length+" 条"));
    for (const row of entries) {
      const section = element("section","");
      section.append(element("h2",row.title),element("p",subjects[row.subject]+" · "+reasons[row.reason]+
        (row.next ? " · 下次复做 "+row.next : " · 已掌握")),
        ...(row.note ? [element("p",row.note)] : []),element("p","我的复做过程 ____________________________________"));
      pane.append(section);
    }
    pane.hidden = false;
    root.dataset.printReviews = "true";
    requestAnimationFrame(()=>window.print());
  });
}
