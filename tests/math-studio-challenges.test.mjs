import test from "node:test";
import assert from "node:assert/strict";
import {renderExperiment} from "../assets/js/math-studio-models.mjs";
import {angleAt} from "../assets/js/math-studio-numerics.mjs";

const values = (id, state) => renderExperiment(id, state).values;
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, actual + " != " + expected);

test("multiplication chords land on residues and collapse to fewer endpoints for shared divisors", () => {
  const doubled = values("multiplication-circle", {n: 30, k: 2, progress: 50});
  assert.equal(doubled.drawn, 15);
  assert.deepEqual(doubled.destinations.slice(14, 17), [28, 0, 2]);
  assert.equal(new Set(doubled.destinations).size, 15);
  assert.equal(doubled.endpointCount, 15);
  const permuted = values("multiplication-circle", {n: 30, k: 7});
  assert.equal(new Set(permuted.destinations).size, 30);
  assert.equal(permuted.endpointCount, 30);
});

test("folded billiard paths reach the first corner at the common multiple", () => {
  const rectangle = values("mirror-billiards", {w: 6, h: 4, progress: 50});
  assert.deepEqual(rectangle.hitTimes, [0, 4, 6, 8, 12]);
  assert.deepEqual(rectangle.current, [6, 2]);
  assert.deepEqual(rectangle.final, [0, 4]);
  assert.equal(rectangle.bounces, 3);
  assert.equal(values("mirror-billiards", {w: 5, h: 5}).bounces, 0);
  const coprime = values("mirror-billiards", {w: 7, h: 5});
  assert.equal(coprime.period, 35);
  assert.equal(coprime.bounces, 10);
  assert.deepEqual(coprime.final, [7, 5]);
});

test("the snowflake polygon has the displayed perimeter and area at each iteration", () => {
  for (let n = 0; n <= 5; n++) {
    const frame = values("koch-snowflake", {n});
    let twiceArea = 0, perimeter = 0;
    for (let i = 0; i < frame.outline.length; i++) {
      const [x, y] = frame.outline[i];
      const [u, v] = frame.outline[(i + 1) % frame.outline.length];
      twiceArea += x * v - y * u;
      perimeter += Math.hypot(u - x, v - y);
    }
    assert.equal(frame.sides, 3 * 4 ** n);
    close(perimeter / 3, frame.perimeterFactor);
    close(2 * twiceArea / Math.sqrt(3), frame.areaFactor);
    assert.ok(frame.areaFactor < 1.6);
  }
});

test("closing any one of the seven bridges produces a continuous walk using each remaining bridge once", () => {
  const original = values("seven-bridges", {closed: 0});
  assert.deepEqual(original.degree, [5, 3, 3, 3]);
  assert.equal(original.route.length, 0);
  const connections = [[0,1], [0,1], [0,2], [0,2], [0,3], [1,3], [2,3]];
  for (let closed = 1; closed <= 7; closed++) {
    const frame = values("seven-bridges", {closed, progress: 100});
    assert.equal(frame.odd.length, 2);
    assert.equal(frame.steps, 6);
    assert.deepEqual([...frame.bridgeOrder].sort((a,b) => a-b), [1,2,3,4,5,6,7].filter(id => id !== closed));
    for (let i = 1; i < frame.route.length; i++) {
      const stop = frame.route[i];
      const crossing = [frame.route[i - 1].island, stop.island].sort((a,b) => a-b);
      assert.deepEqual(crossing, connections[stop.bridge - 1]);
    }
    assert.deepEqual([frame.route[0].island, frame.route.at(-1).island], frame.odd);
  }
});

test("the birthday threshold lies at 23 and growing the class preserves its existing birthdays", () => {
  assert.equal(values("birthday-match", {n: 1}).probability, 0);
  close(values("birthday-match", {n: 2}).probability, 1 / 365);
  const smaller = values("birthday-match", {n: 22, group: 11});
  const larger = values("birthday-match", {n: 23, group: 11});
  assert.ok(smaller.probability < .5);
  close(larger.probability, 0.5072972343239857);
  assert.deepEqual(larger.birthdays.slice(0, 22), smaller.birthdays);
  assert.ok(larger.birthdays.every(day => day >= 0 && day < 365));
});

test("the football angle matches the geometry and falls to zero at the bottom line", () => {
  assert.equal(values("football-angle", {x: 0, b: 2}).angle, 0);
  const peak = values("football-angle", {x: 4, b: 2});
  close(peak.optimalX, 4);
  close(peak.angle, angleAt([0,0], [4,8], [0,6]) * 180 / Math.PI);
  close(peak.angle, peak.maxAngle);
  assert.ok(values("football-angle", {x: 1, b: 2}).angle < peak.angle);
  assert.ok(values("football-angle", {x: 12, b: 2}).angle < peak.angle);
});

test("three views agree for different block counts until a column becomes empty or taller", () => {
  const one = values("cube-three-views", {h: 1});
  const three = values("cube-three-views", {h: 3});
  assert.deepEqual([three.top, three.front, three.side], [one.top, one.front, one.side]);
  assert.equal(three.count - one.count, 2);
  assert.equal(values("cube-three-views", {h: 0}).top[1][1], false);
  const taller = values("cube-three-views", {h: 4});
  assert.deepEqual(taller.top, one.top);
  assert.deepEqual(taller.front, [2,4,3]);
  assert.deepEqual(taller.side, [2,4,3]);
});

test("the two sides of a fixed chord yield supplementary angles and coincidence is undefined", () => {
  const major = values("inscribed-angle", {theta: 80, phi: 180});
  const minor = values("inscribed-angle", {theta: 80, phi: 360});
  close(major.inscribed, 40);
  close(minor.inscribed, 140);
  close(major.inscribed + minor.inscribed, 180);
  assert.equal(minor.arcAngle, 280);
  for (const phi of [40, 320]) {
    const endpoint = values("inscribed-angle", {theta: 80, phi});
    assert.equal(endpoint.inscribed, null);
    assert.equal(endpoint.arcAngle, null);
  }
});
