const test = require("node:test");
const assert = require("node:assert");
const Geo = require("../js/geo-stats.js");
const Spray = require("../js/spray-sim.js");
const fs = require("node:fs");
const path = require("node:path");

// The same file the page downloads, read the way the page reads it.
const text = fs.readFileSync(path.join(__dirname, "../data/signin-log.csv"), "utf8").trim().split("\n");
const names = text[0].split(",");
const signins = text.slice(1).map((line) => Object.fromEntries(line.split(",").map((v, i) => [names[i], v]))).map((r) => ({ ...r, at: Date.parse((r.time || r.timestamp).replace(" ", "T") + "Z") }));

test("spray: the replay grid says what the page says", () => {
  const grid = Spray.grid(signins).flat();
  assert.equal(grid.length, 30);
  assert.equal(grid.filter((r) => r.account).length, 0, "counting by account never sees it");
  const slow = Spray.grid(signins).map((row) => row.at(-1));
  assert.ok(slow.every((r) => !r.unfamiliar), "one try a day still gets through");
  assert.ok(Spray.grid(signins).every((row) => row.slice(0, -1).every((r) => r.unfamiliar)));
});

test("spray: more addresses never make the address rule stronger", () => {
  const grid = Spray.grid(signins);
  for (let g = 0; g < Spray.GAPS.length; g++) for (let a = 1; a < Spray.ADDRESSES.length; a++) assert.ok(!(grid[a][g].address && !grid[a - 1][g].address));
});

test("austin: a capture curve starts at zero, never falls and ends at everything", () => {
  const curve = Geo.captureCurve([3, 1, 2, 5], [10, 0, 5, 5]);
  assert.equal(curve[0], 0);
  assert.ok(curve.every((v, i) => !i || v >= curve[i - 1]));
  assert.ok(Math.abs(curve.at(-1) - 1) < 1e-12);
  assert.ok(Math.abs(curve[1] - 0.25) < 1e-12, "the area scored 5 holds 5 of 20");
});

test("austin: identical lists have no gap, and a real gap keeps its sign", () => {
  assert.equal(Geo.compareLists([0, 1], [1, 0], [50, 50, 50]).gap, 0);
  const r = Geo.compareLists([0], [1], [900, 100, 500]);
  assert.ok(r.low > 0 && r.gap > r.low && r.gap < r.high);
  assert.ok(Math.abs(r.gap - 800 / 1500) < 1e-12);
});
