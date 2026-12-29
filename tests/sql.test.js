const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const initSqlJs = require("../vendor/sqljs/sql-wasm.js");
const { CASES, matches } = require("../js/sql-cases.js");
const bytes = fs.readFileSync(path.join(__dirname, "../data/jail.sqlite"));

for (const question of CASES) {
  test(`SQL: ${question.title}`, async () => {
    const db = new (await initSqlJs()).Database(new Uint8Array(bytes));
    assert.ok(matches(question.expect, db.exec(question.sql)));
    db.close();
  });
}

test("SQL: the audit finds seven entries and leaves five alone", async () => {
  const db = new (await initSqlJs()).Database(new Uint8Array(bytes));
  const [set] = db.exec(CASES.find((c) => c.id === "audit").sql);
  assert.deepEqual([...new Set(set.values.map((r) => r[0]))], [3, 4, 7, 8, 9, 11, 12]);
  db.close();
});
