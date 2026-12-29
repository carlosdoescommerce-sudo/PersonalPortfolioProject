const test = require("node:test");
const assert = require("node:assert");
const Data = require("../js/austin-data.js");
const Geo = require("../js/geo-stats.js");
const file = require("../data/austin-auto-theft.json");
const shapes = require("../data/austin-areas.json");

const starts = Data.windowsEnding("2026-11");
const counts = shapes.areas.map((a) => file.crimes.auto.places[a[0]]);
const near = shapes.areas.map((a) => a[4]);

test("windows are five whole years ending with the last month", () => {
  assert.deepEqual(starts, ["2021-12-01", "2022-12-01", "2023-12-01", "2024-12-01", "2025-12-01", "2026-12-01"]);
  assert.equal(Data.windowsEnding("2026-12")[5], "2027-01-01");
});

test("the city's times read correctly without leading zeros", () => {
  assert.deepEqual(["5", "59", "530", "1730", "0"].map(Data.hourOf), [0, 0, 5, 17, 0]);
});

test("grouping counts each row once and sets bad areas aside", () => {
  const row = (day, time, place, status = "N") => ({ occ_date: `${day}T00:00:00.000`, occ_time: time, census_block_group: place, sector: "DA", council_district: "3", clearance_status: status });
  const g = Data.group([
    row("2021-12-01", "0", "4530000001"), row("2026-11-30", "1200", "4530000001", "C"), row("2025-12-01", "2359", undefined),
    row("2021-11-30", "100", "4530000001"), row("2026-12-01", "100", "4530000001")
  ], starts);
  assert.deepEqual(g.total, [1, 0, 0, 0, 2]);
  assert.deepEqual(g.places, { 4530000001: [1, 0, 0, 0, 1] });
  assert.equal(g.month[0] + g.month[48] + g.month[59], 3);
  assert.deepEqual([g.noPlace, g.midnight, g.noon, g.cleared[4]], [1, 1, 1, 1]);
  assert.equal(g.latest[1 * 24 + 12], 1); // November 30, 2026 is a Monday
});

test("pull keeps asking until a page comes back short", async () => {
  const pages = [Array(25000).fill({}), Array(3).fill({})];
  const asked = [];
  const rows = await Data.pull("auto", starts, async (url) => { asked.push(url); return { ok: true, json: async () => pages[asked.length - 1] }; });
  assert.equal(rows.length, 25003);
  assert.match(asked[1], /offset=25000/);
  await assert.rejects(Data.pull("auto", starts, async () => ({ ok: false, status: 503 })), /503/);
});

test("neighbors go both ways", () => {
  near.forEach((list, i) => list.forEach((j) => assert.ok(near[j].includes(i))));
});

test("hot spots and clustering match PySAL", () => {
  const latest = counts.map((c) => c[4]);
  const z = Geo.giStar(latest, near);
  assert.ok(Math.abs(Math.max(...z) - 6.0384) < 1e-3);
  assert.equal(Geo.discoveries(z.map(Geo.normalUpper)).size, 64);
  assert.ok(Math.abs(Geo.moran(latest, near, 99).i - 0.2648) < 1e-3);
});

test("the memo's figures hold", () => {
  const latest = counts.map((c) => c[4]);
  const past = counts.map((c) => c[1] + c[2] + c[3]);
  const sizes = shapes.areas.map((a) => a[3]);
  assert.equal(Geo.backtest(past, latest, sizes, 33).caught.toFixed(3), "0.176");
  assert.equal(Geo.backtest(latest, latest, sizes, 33).caught.toFixed(3), "0.210");
  assert.equal(Geo.areasHolding(latest, 0.5), 113);
});
