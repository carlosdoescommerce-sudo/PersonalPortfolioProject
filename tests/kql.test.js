const test = require("node:test");
const assert = require("node:assert/strict");
const Kql = require("../js/kql.js");
const tables = require("../js/soc-data.js");
const { RULES, check } = require("../js/detections.js");

const T = { Nums: [{ n: 1, g: "a" }, { n: 2, g: "a" }, { n: 5, g: "b" }], Names: [{ g: "a", label: "Alpha" }, { g: "c", label: "Gamma" }] };
const rows = (q, t = T) => Kql.execute(q, t).rows;

test("arithmetic follows the usual order", () => assert.equal(rows("Nums | take 1 | project x = 2 + 3 * 4 - 6 / 2")[0].x, 11));
test("and binds tighter than or", () => assert.equal(rows("Nums | where n == 1 or n == 5 and g == \"a\"").length, 1));
test("summarize groups and counts", () => assert.deepEqual(rows("Nums | summarize c = count(), s = sum(n) by g | order by g asc"), [{ g: "a", c: 2, s: 3 }, { g: "b", c: 1, s: 5 }]));
test("summarize on no rows returns one row of zero", () => assert.deepEqual(rows("Nums | where n > 99 | summarize c = count()"), [{ c: 0 }]));
test("order by is descending unless told otherwise", () => assert.deepEqual(rows("Nums | order by n | project n").map((r) => r.n), [5, 2, 1]));
test("join kinds", () => {
  assert.equal(rows("Nums | join kind=inner (Names) on g").length, 2);
  assert.equal(rows("Nums | join (Names) on g").length, 1);
  assert.equal(rows("Nums | join kind=leftanti (Names) on g").length, 1);
  assert.equal(rows("Nums | join kind=leftouter (Names) on g").find((r) => r.g === "b").label, null);
  assert.deepEqual(Kql.execute("Nums | join kind=inner (Names) on g", T).columns, ["n", "g", "g1", "label"]);
});
test("text operators ignore case, == does not", () => {
  assert.equal(rows("Names | where label contains \"ALP\"").length, 1);
  assert.equal(rows("Names | where label == \"alpha\"").length, 0);
  assert.equal(rows("Names | where label =~ \"alpha\"").length, 1);
  assert.equal(rows("Names | where label !startswith \"al\"").length, 1);
});
test("dates, spans and bin", () => {
  const t = { E: [{ t: new Date("2026-10-15T23:06:01Z") }, { t: new Date("2026-10-15T23:59:59Z") }] };
  assert.equal(rows("E | summarize c = count() by bin(t, 1h)", t).length, 1);
  assert.equal(rows("E | where t > datetime(2026-10-15 23:30)", t).length, 1);
  assert.equal(Kql.format(rows("E | summarize d = max(t) - min(t)", t)[0].d), "00:53:58");
  assert.equal(rows("E | where t between (datetime(2026-10-15) .. datetime(2026-10-15 23:10))", t).length, 1);
});
test("in works with a list and with a query", () => {
  assert.equal(rows("Nums | where g in (\"b\", \"c\")").length, 1);
  assert.equal(rows("Nums | where g !in (Names | project g)").length, 1);
});
test("a verbatim string keeps its backslashes", () => {
  assert.equal(rows("Nums | extend s = \"a.b\" | where s matches regex @\"^a\\.b$\" | take 1").length, 1);
});
test("errors say what and where", () => {
  assert.throws(() => rows("Nums | where missing == 1"), /no column named "missing"/);
  assert.throws(() => rows("Nope | take 1"), /no table named "Nope"/);
  assert.throws(() => rows("Nums | where (n == 1"), /Expected "\)"/);
  assert.throws(() => rows("Nums | partition by g (take 1)"), (e) => e.at === 7);
  assert.throws(() => rows("Nums | extend x = constructor(1)"), /not supported/);
});
for (const rule of RULES) {
  test(`detection: ${rule.name}`, () => {
    const result = check(rule, Kql.execute(rule.query, tables));
    assert.deepEqual([result.found, result.extra, result.missed], [rule.expect, 0, 0]);
  });
}
test("volume alone would flag r.simms", () => {
  const loose = Kql.execute("OfficeActivity | where Operation == \"FileDownloaded\" | summarize f = dcount(OfficeObjectId) by UserId, bin(TimeGenerated, 1h) | where f >= 15", tables);
  assert.ok(loose.rows.some((r) => r.UserId.startsWith("r.simms")));
});
