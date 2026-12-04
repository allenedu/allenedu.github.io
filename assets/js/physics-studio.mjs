import {setMath} from "./math-renderer.mjs?v=school3";
import {formatNumber, parametersFor, physicsModel} from "./physics-studio-models.mjs?v=2";
import {paintPhysicsScene, sceneWidth, sceneHeight} from "./physics-studio-scenes.mjs?v=2";

const page = document.querySelector("[data-physics-studio]");
if (page) startStudio(page);

function startStudio(root) {
  const $ = selector => root.querySelector(selector);
  const all = selector => Array.from(root.querySelectorAll(selector));
  const {experiments} = JSON.parse($("[data-pl-data]").textContent);
  const byId = new Map(experiments.map(experiment => [experiment.id, experiment]));
  const catalog = all("[data-pl-card]");
  const shortcuts = all("[data-pl-start]");
  const filters = all("[data-pl-filter]");
  const stage = $("[data-pl-stage]");
  const title = $("[data-pl-title]");
  const canvas = $("[data-pl-canvas]");
  const context = canvas.getContext("2d");
  const view = $("[data-pl-view]");
  const controls = $("[data-pl-controls]");
  const presets = $("[data-pl-presets]");
  const play = $("[data-pl-play]");
  const timeline = $("[data-pl-time]");
  const elapsed = $("[data-pl-elapsed]");
  const status = $("[data-pl-status]");
  const shareField = $("[data-pl-share-field]");
  const metrics = $("[data-pl-readings]");
  const cache = new Map();
  const controlNodes = new Map();
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let active, values, model, time = 0, animation = 0;
  let measureNodes = [], presetNodes = [];
  let category = "全部";

  function element(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content) node.textContent = content;
    return node;
  }

  function paint() {
    if (!context || !model) return;
    const pixelRatio = Math.min(devicePixelRatio || 1, 2.5);
    const width = Math.round(canvas.getBoundingClientRect().width * pixelRatio);
    if (!width) return;
    const height = Math.round(width * sceneHeight / sceneWidth);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    context.setTransform(width / sceneWidth, 0, 0, height / sceneHeight, 0, 0);
    paintPhysicsScene(context, active.id, model, values, model.position(time), time,
      document.documentElement.dataset.theme === "dark");
  }

  function renderFrame() {
    paint();
    const phase = time / model.duration;
    const timeScale = model.timeScale ?? 1;
    const digits = model.duration * timeScale < 1 ? 3 : 2;
    const label = model.illustration ? Math.round(100 * phase) + "%"
      : formatNumber(time * timeScale, digits) + " " + (model.timeUnit ?? "s");
    timeline.value = Math.round(phase * 1000);
    timeline.setAttribute("aria-valuetext", label);
    elapsed.textContent = label;
    const readings = model.readings(model.position(time), time);
    if (measureNodes.length !== readings.length) {
      measureNodes = readings.map(entry => {
        const cell = element("div");
        const value = element("dd");
        cell.append(element("dt", "", entry.label), value);
        return {cell, value};
      });
      metrics.replaceChildren(...measureNodes.map(node => node.cell));
    }
    readings.forEach((entry, index) => {
      if (measureNodes[index].value.textContent !== entry.value) measureNodes[index].value.textContent = entry.value;
    });
  }

  function setPlayback(playing) {
    play.textContent = playing ? "暂停动画" : (time >= model.duration ? "再播一次" : "播放动画");
    play.setAttribute("aria-pressed", String(playing));
  }

  function stopPlayback() {
    cancelAnimationFrame(animation);
    animation = 0;
    if (model) setPlayback(false);
  }

  function beginPlayback() {
    if (time >= model.duration) time = 0;
    setPlayback(true);
    let lastTime;
    function tick(now) {
      const dt = lastTime === undefined ? 0 : Math.min((now - lastTime) / 1000, .1);
      lastTime = now;
      time += dt * (model.duration / model.screenTime);
      if (time >= model.duration) {
        if (model.loop) time %= model.duration;
        else {
          time = model.duration;
          renderFrame();
          stopPlayback();
          return;
        }
      }
      renderFrame();
      animation = requestAnimationFrame(tick);
    }
    animation = requestAnimationFrame(tick);
  }

  function getHash() {
    const [id, query = ""] = location.hash.slice(1).split("?");
    return byId.has(id) ? {id, parameters: Object.fromEntries(new URLSearchParams(query))} : null;
  }

  function experimentHash() {
    const parameters = new URLSearchParams();
    for (const control of active.controls) {
      if (values[control.key] !== control.initial) parameters.set(control.key, values[control.key]);
    }
    return "#" + active.id + (parameters.size ? "?" + parameters.toString() : "");
  }

  function renderControls() {
    controlNodes.clear();
    controls.replaceChildren();
    for (const control of active.controls) {
      const block = element("div", "ms-control pl-control");
      const id = "pl-param-" + control.key;
      const label = element("label");
      label.htmlFor = id;
      label.append(element("span", "", control.label));
      const input = element(control.options ? "select" : "input");
      input.id = id;
      let output;
      if (control.options) {
        for (const option of control.options) {
          const choice = element("option", "", option.label);
          choice.value = option.value;
          input.append(choice);
        }
      } else {
        input.type = "range";
        for (const key of ["min", "max", "step"]) input[key] = control[key];
        output = element("output");
        output.setAttribute("for", id);
        label.append(output);
      }
      input.addEventListener(control.options ? "change" : "input", () => {
        setParameters({...values, [control.key]: input.value});
      });
      block.append(label, input);
      controls.append(block);
      controlNodes.set(control.key, {input, output});
    }
    presetNodes = active.presets.map(preset => {
      const button = element("button", "", preset.label);
      button.type = "button";
      button.addEventListener("click", () => setParameters({...values, ...preset.values}));
      return {button, preset};
    });
    presets.replaceChildren(...presetNodes.map(({button}) => button));
  }

  function setParameters(input, write = true) {
    stopPlayback();
    time = 0;
    values = parametersFor(active, input);
    cache.set(active.id, values);
    model = physicsModel(active.id, values);
    $("[data-pl-time-label]").textContent = model.illustration ? "演示进度" : "实验时间";
    for (const control of active.controls) {
      const {input: field, output} = controlNodes.get(control.key);
      field.value = values[control.key];
      if (output) {
        output.textContent = String(values[control.key]) + (control.unit ? " " + control.unit : "");
        field.setAttribute("aria-valuetext", output.textContent);
      }
    }
    for (const {button, preset} of presetNodes) {
      const selected = Object.entries(preset.values).every(([key, value]) => values[key] === value);
      button.setAttribute("aria-pressed", String(selected));
    }
    if (write && location.hash !== experimentHash()) history.replaceState(null, "", experimentHash());
    status.textContent = "";
    shareField.hidden = true;
    setPlayback(false);
    renderFrame();
  }

  function selectExperiment(id, {raw, jump = false, write = false} = {}) {
    const experiment = byId.get(id);
    if (!experiment) return;
    active = experiment;
    $("[data-pl-category]").textContent = active.category + " · " + active.level;
    title.textContent = active.title;
    $("[data-pl-summary]").textContent = active.summary;
    $("[data-pl-observe]").textContent = active.observe;
    $("[data-pl-question]").textContent = active.question;
    setMath($("[data-pl-formula]"), active.formula, {display: true});
    measureNodes = [];
    renderControls();
    setParameters(raw ?? cache.get(id), false);
    for (const card of catalog) card.setAttribute("aria-pressed", String(card.dataset.plCard === id));
    for (const shortcut of shortcuts) {
      const selected = shortcut.dataset.plStart === id;
      shortcut.setAttribute("aria-pressed", String(selected));
    }
    if (write && location.hash !== experimentHash()) history.pushState(null, "", experimentHash());
    if (jump) {
      title.focus({preventScroll: true});
      stage.scrollIntoView({block: "start", behavior: reducedMotion.matches ? "auto" : "smooth"});
    }
  }

  function move(step) {
    const index = experiments.indexOf(active);
    const next = experiments[(index + step + experiments.length) % experiments.length];
    selectExperiment(next.id, {write: true});
  }

  function filterCatalog() {
    const words = $("[data-pl-search]").value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let visible = 0;
    for (const card of catalog) {
      const experiment = byId.get(card.dataset.plCard);
      const source = [experiment.title, experiment.category, experiment.level, experiment.summary,
        experiment.observe, ...experiment.controls.map(control => control.label)].join(" ").toLowerCase();
      const matches = (category === "全部" || category === experiment.category) && words.every(word => source.includes(word));
      card.hidden = !matches;
      if (matches) visible++;
    }
    $("[data-pl-count]").textContent = visible + " 个实验";
    $("[data-pl-empty]").hidden = visible !== 0;
  }

  play.addEventListener("click", () => animation ? stopPlayback() : beginPlayback());
  timeline.addEventListener("input", () => {
    stopPlayback();
    time = Number(timeline.value) * model.duration / 1000;
    renderFrame();
    setPlayback(false);
  });
  $("[data-pl-reset]").addEventListener("click", () => setParameters({}));
  $("[data-pl-previous]").addEventListener("click", () => move(-1));
  $("[data-pl-next]").addEventListener("click", () => move(1));
  $("[data-pl-enlarge]").addEventListener("click", event => {
    const expanded = view.classList.toggle("is-enlarged");
    event.currentTarget.textContent = expanded ? "适应宽度" : "放大图像";
    event.currentTarget.setAttribute("aria-pressed", String(expanded));
    view.tabIndex = expanded ? 0 : -1;
    if (!expanded) view.scrollLeft = 0;
    paint();
  });
  $("[data-pl-share]").addEventListener("click", async () => {
    const url = new URL(location.href);
    url.hash = experimentHash();
    try {
      await navigator.clipboard.writeText(url.href);
      status.textContent = "已复制当前实验和参数的链接。";
    } catch {
      shareField.value = url.href;
      shareField.hidden = false;
      shareField.select();
      status.textContent = "可复制下方链接，分享当前实验和参数。";
    }
  });
  for (const card of catalog) card.addEventListener("click", () => selectExperiment(card.dataset.plCard, {jump: true, write: true}));
  for (const shortcut of shortcuts) shortcut.addEventListener("click", () => selectExperiment(shortcut.dataset.plStart, {jump: true, write: true}));
  for (const filter of filters) {
    filter.addEventListener("click", () => {
      category = filter.dataset.plFilter;
      for (const button of filters) button.setAttribute("aria-pressed", String(button === filter));
      filterCatalog();
    });
  }
  $("[data-pl-search]").addEventListener("input", filterCatalog);
  window.addEventListener("hashchange", () => {
    const selection = getHash();
    if (selection) selectExperiment(selection.id, {raw: selection.parameters});
    else if (!location.hash) selectExperiment(experiments[0].id, {raw: {}});
  });
  document.addEventListener("visibilitychange", () => {if (document.hidden) stopPlayback();});
  document.addEventListener("keydown", event => {if (event.key === "Escape") stopPlayback();});
  new ResizeObserver(paint).observe(view);
  new MutationObserver(paint).observe(document.documentElement, {attributes: true, attributeFilter: ["data-theme"]});
  const selection = getHash();
  selectExperiment(selection?.id ?? experiments[0].id, {raw: selection?.parameters});
}
