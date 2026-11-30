const glossary = document.querySelector("[data-pronunciation-base]");
const player = document.querySelector("[data-pronunciation-player]");
const status = document.querySelector("[data-pronunciation-status]");
const instructions = "点词条后的喇叭，听美式读音。";

let playing = null;

function clearPlaying() {
  if (!playing) return;
  playing.button.setAttribute("aria-pressed", "false");
  playing.button.title = "播放美式读音";
  playing = null;
}

function playClip(button, clip) {
  const toggleOff = playing?.button === button;
  player.pause();
  clearPlaying();
  if (toggleOff) return;

  const request = {button};
  playing = request;
  status.textContent = instructions;
  button.setAttribute("aria-pressed", "true");
  button.title = "停止播放";
  player.src = "data:audio/mpeg;base64," + clip;
  player.play().catch(() => {
    if (playing !== request) return;
    clearPlaying();
    status.textContent = "读音暂时无法播放，请再试一次。";
  });
}

function addButton(cell, term, clip) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "allen-pronounce";
  button.lang = "zh-CN";
  button.title = "播放美式读音";
  button.setAttribute("aria-label", "播放美式读音：" + term);
  button.setAttribute("aria-pressed", "false");
  button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
    '<path class="allen-pronounce-speaker" d="M3 9h4l5-4v14l-5-4H3zM16 9a4.2 4.2 0 0 1 0 6m2.5-8.5a7.8 7.8 0 0 1 0 11"/>' +
    '<rect class="allen-pronounce-stop" x="7" y="7" width="10" height="10" rx="1.3"/></svg>';
  button.addEventListener("click", () => playClip(button, clip));
  cell.append(button);
}

async function enablePronunciation() {
  const cells = glossary.querySelectorAll('[data-glossary-row] th[scope="row"]');
  if (!cells.length) return;
  const topic = glossary.dataset.pronunciationTopic.split("/").filter(Boolean).at(-1);
  const url = glossary.dataset.pronunciationBase + encodeURIComponent(topic) + ".json?v=listen1";
  status.hidden = false;
  status.textContent = "正在加载读音…";

  const response = await fetch(url);
  if (!response.ok) throw new Error("Pronunciation audio could not be loaded.");
  const clips = await response.json();
  let available = 0;
  for (const cell of cells) {
    const term = cell.textContent.trim();
    const clip = clips[term];
    if (typeof clip !== "string" || !clip.length) continue;
    addButton(cell, term, clip);
    available++;
  }
  status.textContent = available === cells.length ? instructions : "部分词条的读音暂时无法加载。";
}

if (glossary && player && status) {
  player.addEventListener("ended", () => {
    if (player.ended) clearPlaying();
  });
  window.addEventListener("pagehide", () => {
    player.pause();
    clearPlaying();
  });
  enablePronunciation().catch(() => {
    status.textContent = "读音加载失败，刷新页面可以重试。";
  });
}
