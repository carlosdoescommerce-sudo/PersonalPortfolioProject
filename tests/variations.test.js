const test = require("node:test");
const assert = require("node:assert/strict");
const Kql = require("../js/kql.js");
const tables = require("../js/soc-data.js");
const { RULES } = require("../js/detections.js");
const { VARIATIONS, withoutAttack, test: run } = require("../js/variations.js");

for (const v of VARIATIONS) {
  test(`changed attack: ${v.step}, ${v.change}`, () => {
    const result = run(Kql, RULES, tables, v);
    assert.deepEqual([result.first, result.now], [v.first, v.now]);
  });
}

test("with the attack removed, no attack rule fires", () => {
  const clean = withoutAttack(tables);
  for (const rule of RULES.filter((r) => r.id !== "stale")) {
    assert.equal(Kql.execute(rule.query, clean).rows.length, 0, rule.id);
    if (rule.first) assert.equal(Kql.execute(rule.first, clean).rows.length, 0, `${rule.id}, first version`);
  }
});

test("the first versions still find the original attack", () => {
  for (const rule of RULES.filter((r) => r.first)) assert.ok(Kql.execute(rule.first, tables).rows.length > 0, rule.id);
});
