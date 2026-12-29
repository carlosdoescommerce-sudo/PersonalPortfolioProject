const test = require("node:test");
const assert = require("node:assert/strict");
const Stats = require("../js/stats.js");
const near = (a, b, d = 1e-6) => assert.ok(Math.abs(a - b) < d, `${a} is not close to ${b}`);

test("log gamma", () => { near(Stats.logGamma(5), Math.log(24)); near(Stats.logGamma(0.5), Math.log(Math.sqrt(Math.PI))); });
test("binomial tail", () => near(Stats.binomialUpper(8, 10, 0.5), 56 / 1024));
test("equal rates give a p-value of 1", () => near(Stats.poissonRateTest(5, 1, 5, 1), 1));
test("Holm correction", () => assert.deepEqual(Stats.holm([0.01, 0.04, 0.03]).map((p) => +p.toFixed(4)), [0.03, 0.06, 0.06]));
test("range for a count of 18", () => { const [a, b] = Stats.countRange(18); near(a, 10.66, 0.02); near(b, 28.45, 0.02); });
test("betweenness on a three node line", () => {
  const g = new Map([["a", ["b"]], ["b", ["a", "c"]], ["c", ["b"]]]);
  assert.deepEqual([...Stats.betweenness(g).values()], [0, 1, 0]);
});
test("shrinkage moves a small unit more than a large one", () => {
  const { overall, rates } = Stats.shrinkRates([18, 40, 3], [2, 14, 2]);
  const raw = [9, 40 / 14, 1.5];
  assert.ok(rates[0] < raw[0] && rates[0] > overall && rates[2] > raw[2]);
});
test("random numbers repeat for the same seed", () => { const a = Stats.seeded(35); const b = Stats.seeded(35); assert.equal(a(), b()); });

test("power rises with the size of the difference and matches SciPy", () => {
  const power = (times) => Stats.ratePower(3.0093, times, 2.856, 27.384, 0.05 / 6);
  assert.ok(power(1) < 0.05 / 6);
  assert.ok(power(1.5) < power(2) && power(2) < power(3));
  assert.ok(Math.abs(power(2) - 0.418) < 0.005);
});
