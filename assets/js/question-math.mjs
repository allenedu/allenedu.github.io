import {setMath} from "./math-renderer.mjs?v=study2";

import {questionMathSegments} from "./catalog-content.mjs";

export function appendMath(node, text = "") {
  node.replaceChildren(...questionMathSegments(text).map(part => {
    if (!part.math) return document.createTextNode(part.text);
    const formula = document.createElement("span");
    formula.className = "allen-tex";
    formula.setAttribute("aria-label", part.text);
    setMath(formula, part.text);
    if (!formula.dataset.mathRendered) formula.textContent = part.text;
    return formula;
  }));
}
