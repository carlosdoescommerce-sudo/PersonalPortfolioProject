// run_kql.js: runs a list of queries through js/kql.js, for the comparison in kql_vs_duckdb.py.
// Input (a file): {"tables": {name: {columns: [[name, type]], rows: [...]}}, "queries": [...]}
const fs = require("node:fs");
const path = require("node:path");
const Kql = require(path.join(__dirname, "..", "js", "kql.js"));
const input = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const tables = {};
for (const [name, t] of Object.entries(input.tables)) {
  tables[name] = { columns: t.columns.map((c) => c[0]), rows: t.rows.map((r) => Object.fromEntries(t.columns.map(([c, type], i) => [c, type === "datetime" && r[i] !== null ? new Date(r[i]) : r[i]]))) };
}
const plain = (v) => (v instanceof Date ? v.getTime() : v instanceof Kql.Span ? v.ms : v === undefined ? null : v);
const out = input.queries.map((q) => { try { const t = Kql.execute(q, tables); return t.rows.map((r) => t.columns.map((c) => plain(r[c]))); } catch (e) { return { error: e.message }; } });
fs.writeFileSync(process.argv[3], JSON.stringify(out));
