// check_kql.js: asks Microsoft's own KQL parser about my queries and my engine.
// 1. Are the lab's queries correct KQL, with the right column names and types?
// 2. How many of the public Microsoft Sentinel rules can js/kql.js read and run?
//
// Run:  npm install --no-save bridge.js@2.10.0 @kusto/language-service-next@12.4.1 yaml@2.9.1   (Microsoft's parser)
//       node analysis/check_kql.js [folder from github.com/Azure/Azure-Sentinel]
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.join(__dirname, "..");
const Kql = require(path.join(root, "js", "kql.js"));
const tables = require(path.join(root, "js", "soc-data.js"));
const { RULES, HUNTS } = require(path.join(root, "js", "detections.js"));

const paths = [process.cwd(), ...(process.env.KUSTO ? [process.env.KUSTO] : [])]; // where the packages were installed
const home = path.dirname(require.resolve("@kusto/language-service-next/package.json", { paths }));
const YAML = require(require.resolve("yaml", { paths }));
const box = { console, setTimeout, clearTimeout };
box.globalThis = box; box.self = box; vm.createContext(box);
["bridge.min.js", "Kusto.Language.Bridge.min.js"].forEach((f) => vm.runInContext(fs.readFileSync(path.join(home, f), "utf8"), box, { filename: f }));
const { Language } = box.Kusto;
const errors = (code) => { const d = code.GetDiagnostics(); const out = []; for (let i = 0; i < (d.Count ?? d.getCount()); i += 1) if (d.getItem(i).Severity === "Error") out.push(d.getItem(i).Message); return out; };

const typeOf = (v) => (v instanceof Date ? "datetime" : typeof v === "number" ? (Number.isInteger(v) ? "long" : "real") : Array.isArray(v) ? "dynamic" : typeof v === "boolean" ? "bool" : "string");
const schemas = Object.entries(tables).map(([name, rows]) => Language.Symbols.TableSymbol.From(`(${Object.keys(rows[0]).map((c) => `${c}: ${typeOf(rows.find((r) => r[c] !== null)[c])}`).join(", ")})`).WithName(name));
const lab = Language.GlobalState.Default.WithDatabase(new Language.Symbols.DatabaseSymbol.ctor("lab", schemas));
const strict = (q) => errors(Language.KustoCode.ParseAndAnalyze(q, lab));
if (!strict("SigninLogs | where NoSuchColumn == 1").length) throw new Error("The check itself is broken: it let a wrong column through");
let wrong = 0;
const queries = [...RULES.flatMap((r) => [r.query, r.first]), ...HUNTS.map((h) => h.query)].filter(Boolean);
queries.forEach((q) => { const e = strict(q); if (e.length) { wrong += 1; console.log("Not correct KQL:", e[0], "\n", q); } });
console.log(`${queries.length - wrong} of ${queries.length} lab queries are correct KQL according to Microsoft's parser.`);

const folder = process.argv[2];
if (folder) {
  const seen = new Map();
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).forEach((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return walk(full);
    if (!/\.ya?ml$/i.test(e.name)) return;
    let rule;
    try { rule = YAML.parse(fs.readFileSync(full, "utf8").replace(/^\ufeff/, "")); } catch (e) { return; }
    const text = rule && typeof rule.query === "string" ? rule.query.trim() : "";
    if (text && !seen.has(text)) seen.set(text, path.relative(folder, full));
  });
  walk(path.join(folder, "Detections")); walk(path.join(folder, "Hunting Queries"));
  const solutions = path.join(folder, "Solutions");
  fs.readdirSync(solutions).forEach((s) => { const a = path.join(solutions, s, "Analytic Rules"); if (fs.existsSync(a)) walk(a); });
  const tally = { rules: 0, official: 0, read: 0, run: 0, wronglyAccepted: 0 };
  seen.forEach((file, text) => {
    tally.rules += 1;
    const official = errors(Language.KustoCode.Parse(text)).length === 0;
    if (official) tally.official += 1;
    let mine = true; let can = false;
    try { can = Kql.unsupported(text).length === 0; } catch (e) { mine = false; }
    if (mine && !official) tally.wronglyAccepted += 1;
    if (mine && official) { tally.read += 1; if (can) tally.run += 1; }
  });
  tally.parser = JSON.parse(fs.readFileSync(path.join(home, "package.json"), "utf8")).version;
  console.log(tally);
  if (process.argv[3]) fs.writeFileSync(path.join(root, "data", "kql-rules.json"), `${JSON.stringify({ ...tally, commit: process.argv[3], labQueries: queries.length }, null, 1)}\n`);
}
process.exit(wrong ? 1 : 0);
