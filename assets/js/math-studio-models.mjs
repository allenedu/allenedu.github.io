import functions from "./math-studio-functions.mjs?v=school3";
import geometry from "./math-studio-geometry.mjs?v=school3";
import derivatives from "./math-studio-derivatives.mjs?v=play4";
import integrals from "./math-studio-integrals.mjs?v=school3";
import advanced from "./math-studio-advanced.mjs?v=school3";
import foundations from "./math-studio-foundations.mjs?v=school3";
import calculus from "./math-studio-calculus.mjs?v=school3";
import exploration from "./math-studio-exploration.mjs?v=school3";
import schoolAlgebra from "./math-studio-school-algebra.mjs?v=school3";
import schoolGeometry from "./math-studio-school-geometry.mjs?v=play4";
import schoolStatistics from "./math-studio-school-statistics.mjs?v=play4";
import patterns from "./math-studio-patterns.mjs?v=play4";
import puzzles from "./math-studio-puzzles.mjs?v=play4";
import applications from "./math-studio-applications.mjs?v=play4";
import {stateFor} from "./math-studio-core.mjs?v=school3";
import {formulaTex,symbols} from "./math-studio-tex.mjs?v=school3";
const newExperiments = [...patterns, ...puzzles, ...applications];
const newIn = category => newExperiments.filter(model => model.category === category);
export const experiments = [
  ...foundations, ...newIn("数与图形"),
  ...functions, ...schoolAlgebra.filter(model => model.category === "函数与代数"),
  ...geometry, ...schoolGeometry, ...newIn("几何与三角"),
  ...derivatives, ...calculus.filter(model => model.category === "极限与导数"),
  ...integrals, ...calculus.filter(model => model.category === "积分与累积"),
  ...schoolAlgebra.filter(model => model.category === "数列与级数"),
  ...advanced, ...newIn("数列与级数"), ...exploration, ...schoolStatistics, ...newIn("概率与统计")
];
export const categories=["数与图形","函数与代数","几何与三角","极限与导数","积分与累积","数列与级数","微分方程","概率与统计"];
export const metadata = experiments.map(({id, title, category, level, symbol, symbolTex, summary, keywords, shortcut}) => ({
  id, title, category, level, symbol: symbol || "", symbolTex: symbolTex || symbols[id], summary, keywords,
  ...(shortcut ? {shortcut} : {})
}));
const animationKeys={quadratic:"h",linear:"m","absolute-value":"h",exponential:"t",logarithm:"t",reciprocal:"a","unit-circle":"theta","sine-wave":"phi",pythagoras:"a",triangle:"theta",ellipse:"theta",vectors:"theta",complex:"phi","function-limit":"h","epsilon-delta":"delta","secant-tangent":"h","derivative-sign":"t","linear-approximation":"radius",newton:"steps",riemann:"n","signed-area":"b","fundamental-theorem":"theta",quadrature:"pairs","between-curves":"t","arc-length":"n","geometric-series":"n",taylor:"m",fourier:"n",euler:"n",logistic:"t"};
export const animationControl=model=>model.controls.find(c=>c.key===(model.animate||animationKeys[model.id]))||model.controls[0];
export function getExperiment(id){return experiments.find(item=>item.id===id);}
export function renderExperiment(id,raw={}){
  const model=getExperiment(id);
  if(!model)throw new Error("Unknown mathematics experiment: "+id);
  const state=stateFor(model,raw);
  return {model,state,...model.render(state),formulaTex:model.tex?model.tex(state):formulaTex(id,state)};
}
