import {dateKey} from "./study-state.mjs?v=2";
import {changeStored, readLocal} from "./learning-progress.mjs?v=2";

const consentKey = "allen-diagnostics-enabled-v1";
const countsKey = "allen-diagnostics-counts-v1";
const categories = new Set(["home","course","practice","study","mock","papers","tools","lab","help","unknown"]);
const dayPattern = /^\d{4}-\d{2}-\d{2}$/;
const maxDays = 28;
const maxPerDay = 9999;

export function rollup(records, day, page, kind) {
  const next = {};
  const first = new Date(day + "T00:00:00Z");
  first.setUTCDate(first.getUTCDate() - (maxDays - 1));
  const cutoff = first.toISOString().slice(0,10);
  const dates = [...new Set([...Object.keys(records), day])].filter(date => dayPattern.test(date) && date >= cutoff && date <= day)
    .sort().slice(-maxDays);
  for (const date of dates) {
    const rows = records[date] ?? {};
    next[date] = {};
    for (const category of categories) {
      const row = rows[category];
      if (!row && (date !== day || category !== page)) continue;
      const count = key => Number.isSafeInteger(row?.[key]) && row[key] >= 0 ? Math.min(row[key], maxPerDay) : 0;
      next[date][category] = {visits: count("visits"), errors: count("errors")};
    }
  }
  const row = next[day]?.[page];
  if (row && (kind === "visits" || kind === "errors")) row[kind] = Math.min(maxPerDay, row[kind] + 1);
  return next;
}

if (typeof document !== "undefined") {
  const category = document.documentElement.dataset.diagnosticsPage;
  const panel = document.querySelector("[data-diagnostics]");
  if (categories.has(category)) {
    let captured = false;
    const enabled = () => localStorage.getItem(consentKey) === "yes";
    function record(kind) {
      try {
        if (!enabled()) return;
        const today = dateKey();
        void changeStored(countsKey, {}, old => enabled() ? rollup(old ?? {}, today, category, kind) : {})
          .catch(() => {});
      } catch { /* The site continues to work when diagnostics are unavailable. */ }
    }
    function recordError(event) {
      if (captured || (event.type === "error" && !(event instanceof ErrorEvent))) return;
      captured = true;
      record("errors");
    }
    record("visits");
    window.addEventListener("error", recordError);
    window.addEventListener("unhandledrejection", recordError);
    if (panel) {
      const consent = panel.querySelector("input");
      const notice = panel.querySelector("[role=status]");
      const announce = message => {notice.textContent = message;};
      panel.hidden = false;
      try {consent.checked = enabled();}
      catch {
        consent.disabled = true;
        announce("浏览器无法访问本地存储。");
      }
      consent.addEventListener("change", () => {
        try {
          if (consent.checked) localStorage.setItem(consentKey, "yes");
          else localStorage.removeItem(consentKey);
          announce(consent.checked ? "已开启本机统计，从下一次访问起记录。" : "已停用。你仍可导出或删除此前的统计。");
        } catch {announce("无法保存此设置。");}
      });
      panel.querySelector("[data-diagnostics-export]").addEventListener("click", () => {
        try {
          const counts = rollup(readLocal(countsKey, {}), dateKey(), "unknown", "");
          const blob = new Blob([JSON.stringify({format:"allen-local-diagnostics",version:1,counts},null,2)],
            {type:"application/json"});
          const href = URL.createObjectURL(blob);
          const download = document.createElement("a");
          download.href = href;
          download.download = "Allen-本机诊断-" + dateKey() + ".json";
          download.click();
          setTimeout(() => URL.revokeObjectURL(href), 1000);
          announce("本机统计已下载。");
        } catch {announce("本机统计无法读取。");}
      });
      panel.querySelector("[data-diagnostics-clear]").addEventListener("click", async () => {
        const clear = () => localStorage.removeItem(countsKey);
        try {
          await (navigator.locks ? navigator.locks.request(countsKey, clear) : Promise.resolve().then(clear));
          announce("已删除本机统计。");
        } catch {announce("无法删除本机统计。");}
      });
    }
  }
}
