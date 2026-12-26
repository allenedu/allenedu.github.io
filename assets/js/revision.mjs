import {setFormulaText} from "./math-fragments.mjs?v=1";

const root = document.querySelector("[data-revision]");
if (root) {
  const query = root.querySelector("[data-revision-query]");
  const course = root.querySelector("[data-revision-course]");
  const count = root.querySelector("[data-revision-count]");
  const empty = root.querySelector("[data-revision-empty]");
  const clean = text => text.normalize("NFKC").toLowerCase();
  const cards = [...root.querySelectorAll("[data-revision-card]")].map(card => ({
    card, text: clean(card.textContent + " " + card.dataset.terms)
  }));

  function filter() {
    const terms = clean(query.value.trim()).split(/\s+/);
    let visible = 0;
    for (const {card, text} of cards) {
      card.hidden = (course.value && card.dataset.course !== course.value)
        || !terms.every(term => text.includes(term));
      if (!card.hidden) visible++;
    }
    count.textContent = "显示 " + visible + " / " + cards.length + " 个知识点";
    empty.hidden = visible > 0;
  }

  function openCard() {
    const target = cards.find(({card}) => "#" + card.id === location.hash)?.card;
    if (!target) return;
    if (target.hidden) {
      query.value = "";
      course.value = "";
      filter();
    }
    target.open = true;
    target.scrollIntoView({block: "start"});
  }

  for (const node of root.querySelectorAll("[data-formula-text]")) {
    setFormulaText(node, node.dataset.formulaText);
  }
  root.querySelector("[data-revision-controls]").hidden = false;
  query.addEventListener("input", filter);
  course.addEventListener("change", filter);
  window.addEventListener("hashchange", openCard);
  filter();
  openCard();
}
