import {setMath} from "./math-renderer.mjs?v=study2";

export function appendMath(node, text = "") {
  node.replaceChildren(...text.split("$").map((part, index) => {
    if (index % 2 === 0) return document.createTextNode(part);
    const formula = document.createElement("span");
    formula.className = "allen-tex";
    formula.setAttribute("aria-label", part);
    setMath(formula, part);
    if (!formula.dataset.mathRendered) formula.textContent = part;
    return formula;
  }));
}
