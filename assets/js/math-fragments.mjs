import {setMath} from "./math-renderer.mjs?v=school3";

export function setFormulaText(node, text) {
  const parts = String(text).split("$").map((part, index) => {
    if (index % 2 === 0) return document.createTextNode(part);
    const formula = document.createElement("span");
    formula.className = "allen-tex";
    formula.setAttribute("aria-label", part);
    setMath(formula, part);
    if (!formula.dataset.mathRendered) formula.textContent = part;
    return formula;
  });
  node.replaceChildren(...parts);
}
