// The New York City jail project: the statistics on small cases with known answers, then the page's numbers.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const J = require("../js/jail-attacks.js");
const data = require("../data/nyc-jails.json");
const page = fs.readFileSync(path.join(__dirname, "../jail-attacks.html"), "utf8").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const near = (a, b, d) => assert.ok(Math.abs(a - b) < d, `${a} is not close to ${b}`);

const starts = J.monthStarts(data.from, data.to);
const split = J.separate(data);
const jails = Object.values(split).filter((d) => d.length >= 20);
const PUBLISHED = { 2019: 7938, 2020: 5841, 2021: 4961, 2022: 5559, 2023: 5873, 2024: 6206, 2025: 6823, 2026: 6954 };
const people = J.population(data.admitted, data.discharged, PUBLISHED, [2018, 1]);

test("months start on the right days", () => {
  assert.deepEqual(J.monthStarts("2024-01-01", "2024-03-31"), [0, 31, 60, 91]);
  assert.equal(starts.length, 108);
});
test("gaps counts every pair once", () => assert.deepEqual(J.gaps([5, 1, 2, 2], 4), [1, 2, 0, 2, 1]));
test("a planted change in the rate is found where it was put", () => {
  const counts = Array.from({ length: 40 }, (_, i) => (i < 22 ? 10 : 30));
  assert.deepEqual(J.rateSteps(counts, counts.map(() => 1000)).steps.map((s) => [s.start, s.end, Math.round(s.rate)]), [[0, 22, 10], [22, 40, 30]]);
  assert.equal(J.rateSteps(Array(40).fill(10), Array(40).fill(1000)).steps.length, 1);
});
test("the follow-up test notices attacks that come in chains and ignores ones that don't", () => {
  const chained = Array.from({ length: 100 }, (_, i) => [i * 32, i * 32 + 2]).flat();
  assert.ok(J.followTest([chained], "month", starts, { times: 199 }).week.p <= 0.01);
  const steady = Array.from({ length: 200 }, (_, i) => i * 16);
  assert.ok(J.followTest([steady], "month", starts, { times: 199 }).week.p > 0.5);
});
test("shuffled attacks stay in their own month", () => {
  const only = J.followTest([[3, 20, 40]], "month", [0, 1, 2, 3, 4, 40, 41], { times: 20 });
  assert.equal(only.byGap[1].high <= 1, true);
});
test("the data has the counts the page gives", () => {
  assert.equal(Object.values(data.attacks).flat().length, 2495);
  assert.equal(Object.values(split).flat().length, 2422);
  assert.equal(data.hours.flat().reduce((a, b) => a + b, 0), 2495);
  assert.equal(data.fights.reduce((a, b) => a + b, 0), 50561);
  assert.match(page, /2,495/);
});
test("the population estimate hits every published yearly average", () => {
  Object.entries(PUBLISHED).forEach(([year, value]) => {
    const list = people.filter((_, i) => 2018 + Math.floor(i / 12) + (i % 12 >= 6 ? 1 : 0) === Number(year));
    near(list.reduce((a, b) => a + b, 0) / list.length, value, 1);
  });
});
test("the four steps are the ones on the page", () => {
  const { steps } = J.rateSteps(J.perMonth(Object.values(data.attacks).flat(), starts), people);
  assert.deepEqual(steps.map((s) => [s.start, s.count, +s.rate.toFixed(1)]), [[0, 231, 1.2], [26, 139, 2.6], [38, 1191, 6.5], [70, 934, 3.8]]);
});
test("the main finding: 57% more by the wrong comparison, 3% by the fair one", () => {
  const any = J.followTest(jails, "any", starts).week;
  const month = J.followTest(jails, "month", starts).week;
  assert.equal(any.seen, 3778);
  assert.equal(Math.round((any.seen / any.mean - 1) * 100), 57);
  assert.equal(Math.round((month.seen / month.mean - 1) * 100), 3);
  assert.equal(month.p.toFixed(3), "0.012");
  assert.match(page, /57%/);
  assert.match(page, /p = 0\.012/);
});
test("the forecast rule is chosen on early years and scored on later ones", () => {
  const table = Object.keys(split).sort().filter((k) => split[k].length >= 20).map((k) => J.weekly(split[k], 465));
  const windows = [1, 2, 4, 8, 13, 26, 52];
  const best = windows.map((n) => [J.forecast(table, n, 52, 261).miss, n]).sort((a, b) => a[0] - b[0])[0][1];
  assert.equal(best, 13);
  assert.equal(J.forecast(table, 13, 261, 465).share.toFixed(2), "0.57");
  assert.equal(J.forecast(table, 1, 261, 465).share.toFixed(2), "0.48");
  assert.equal(J.forecast(table, 13, 261, 465).best.toFixed(2), "0.75");
});
