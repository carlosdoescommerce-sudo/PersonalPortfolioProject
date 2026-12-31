// The longer studies are not rerun here. These tests make sure the pages quote their saved results correctly.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const data = (n) => JSON.parse(fs.readFileSync(path.join(__dirname, "../data", `${n}.json`), "utf8"));
const text = (page) => fs.readFileSync(path.join(__dirname, "..", `${page}.html`), "utf8").replace(/<svg[\s\S]*?<\/svg>/g, " ").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ");
const says = (page, ...parts) => { const t = text(page); parts.forEach((p) => assert.ok(t.includes(String(p)), `${page} should say “${p}”`)); };
const pct = (x, d = 0) => `${(100 * x).toFixed(d)}%`;
const n = (x) => x.toLocaleString("en-US");

test("Austin forecasts", () => {
  const d = data("austin-forecast"); const m = Object.fromEntries(d.models.map((x) => [x.key, x]));
  says("austin-auto-theft", `${d.periods} forecasts in a row`, `${n(d.thefts)} thefts`, `fading average caught ${pct(m.faded.caught, 1)}`, n(d.repeat.byDay[0][0]), n(Math.floor(d.repeat.byDay[0][1])), `The best possible list ${pct(d.best, 1)}`);
  assert.ok(Math.abs(m.faded.caught - m.trees.caught) < 0.001 && m.faded.gap[1] > 0);
});
test("jail aftershock model", () => {
  const { fit, checks, byJail } = data("jail-hawkes");
  says("jail-attacks", `${Math.round(100 * fit.share + 0.01)}% of attacks in the follow-up group`, `halves every ${fit.fast} days`, `RESH ${pct(byJail.RESH.share)}`, `false alarm ${pct(checks[0].flagged)}`);
});
test("incident forecast and the advice that follows from it", () => {
  const d = data("incident-bayes"); const e = Object.fromEntries(d.evening.map((x) => [x.unit, x])); const u = d.units.find((x) => x.unit === "E");
  says("incident-rates", `${pct(u.highest)} chance of being the riskiest unit`, `is C (${pct(e.C.best)}), then D (${pct(e.D.best)}), then E (${pct(e.E.best)})`, `C and D (${pct(d.bestTwo[0][1])})`, "put one extra officer in Unit E and have a second cover Units C and D");
  assert.ok(e.C.next > e.E.next && u.rate === Math.max(...d.units.map((x) => x.rate)));
});
test("record matching and the PostgreSQL file", () => {
  const m = data("record-linkage"); const s = data("records-schema");
  says("jail-records-sql", pct(m.methods[0].spanish.recall, 1), pct(m.methods[3].spanish.recall, 1), `${m.methods[3].all.wrong} wrong matches`, `${m.review.pairs} pairs`, `${s.entries.filter((x) => x.ok).length} are accepted`, `All ${s.tries.length} held`);
  assert.ok(s.tries.every((t) => t.held));
});
test("the real wiretap network", () => {
  const d = data("caviar"); const w = Object.fromEntries(d.watch.map((x) => [x.rule, x])); const never = w["The first five, never changed"].byPhase;
  says("contact-analysis", `${d.people} people`, `from hearing ${pct(never[0])} of calls to ${pct(never.at(-1))}`, pct(w["Busiest in this phase"].mean, 1), pct(w["Highest betweenness"].worst, 1));
});
test("ransomware base rates", () => {
  const d = data("leak-sites");
  says("dallas-ransomware-brief", `${n(d.posts)} posts from ${d.groups} groups`, ...d.alive.map((x) => pct(x)), "The total rose in three cases, stayed level in one and fell in one");
  const change = d.exits.map((e) => e.after / e.before - 1);
  assert.deepEqual([change.filter((c) => c > 0.02).length, change.filter((c) => Math.abs(c) <= 0.02).length, change.filter((c) => c < -0.02).length], [3, 1, 1]);
  assert.ok(d.royal[1] > d.blacksuit[0], "the two names overlapped");
});
test("Army contracts", () => {
  const d = data("army-contracts");
  says("army-intelligence-modernization", `${d.orders.length} orders worth $${Math.round(d.dollars / 1e6)} million`, `gap of ${Math.round(d.gap.months)} months`, `$${d.titan.obligatedMillions} million`, `$${d.titan.withOptionsMillions} million`);
  assert.equal(d.orders.filter((o) => o.training && o.signed < "2024").length, 5);
});
test("recorded sign-in attacks", () => {
  const d = data("real-signins"); const c = (k) => d.sets.filter((s) => s.caught[k]).length;
  says("signin-triage", `caught ${c("account")} of ${d.sets.length}`, `per address caught ${c("address")}`, `caught all ${c("anywhere")}`, `${d.ssh.tries} failed or guessed sign-ins`);
});
test("Suricata rules", () => {
  const d = data("dns-tunnels");
  assert.ok(d.captures.length === 5 && d.captures.every((c) => c.long || c.raw));
  says("dns-packet-lab", `the most long names in five minutes was ${d.normal.mostLongInFiveMinutes}`, "walked past 3 times out of 4");
  assert.match(fs.readFileSync(path.join(__dirname, "../detections/suricata/dns-tunnel.rules"), "utf8"), /count 25, seconds 300/);
});
test("query engine exams", () => {
  const r = data("kql-rules"); const q = data("kql-check");
  says("detection-lab", `${n(r.read)} of ${n(r.official)} valid rules`, pct(r.read / r.official, 1), `${n(q.same)} of ${n(q.queries)} queries`);
  assert.equal(r.wronglyAccepted, 0);
  says("index", pct(r.read / r.official, 1)); says("projects", pct(r.read / r.official, 1));
});
test("rarity on recorded attacks", () => {
  const { sets } = data("process-rarity"); const g = sets.final.general["20"];
  says("endpoint-lab", `rarity caught ${g.caught} of ${sets.final.recordings} attacks`, `found ${g.newToRules} the public rules missed`);
  assert.ok(g.caught > 4 * g.byLuck && sets.third.general["20"].caught < sets.third.general["20"].byLuck);
});
test("rule lists", () => {
  const d = data("rule-pack");
  says("real-attack-test", `caught ${d.sizes[50].test} of ${d.testRecordings} new ones`, `silencing ${d.quiet[0].switchedOff} loud ones caught ${d.quiet[0].test}`, `all ${n(d.allNoise)} false alerts`);
  assert.equal(d.sizes[50].train, d.sizes[50].bestPossible);
});
test("role matching on outside jobs", () => {
  const d = data("role-match-methods");
  says("role-match", "17 of the 22 outside jobs", `${d.methods["TF-IDF"].outside.top3} of 22`, `${d.methods.LSA.hidden.top3} of ${d.methods.LSA.hidden.trials}`);
  assert.ok(d.methods.LSA.hidden.top3 > d.methods["TF-IDF"].hidden.top3 && d.methods.LSA.outside.top3 <= d.methods["TF-IDF"].outside.top3);
});
test("knowledge graph rules", () => {
  const d = data("kb-graph"); const bad = d.checks["Health advice must name a source on the same page"].failed.length;
  says("knowledge-base-case-study", `${n(d.facts)} linked facts`, `${bad} of ${d.healthPages} health pages name no source`);
  assert.equal(Object.values(d.checks).filter((c) => c.failed.length).length, 1);
});
test("readiness proofs", () => { const d = data("readiness-proofs"); says("le-intel-readiness", `${n(d.agree)} of ${n(d.grid)} combinations`); });
test("parts list: every shipped file is listed with its real fingerprint", () => {
  const crypto = require("node:crypto");
  const files = data("sbom.cdx").components.flatMap((c) => c.components || []);
  files.forEach((f) => assert.equal(f.hashes[0].content, crypto.createHash("sha256").update(fs.readFileSync(path.join(__dirname, "..", f.name))).digest("hex"), f.name));
  const shipped = ["fonts", "vendor/sqljs"].flatMap((d) => fs.readdirSync(path.join(__dirname, "..", d)).filter((f) => /\.(woff2|js|wasm)$/.test(f)).map((f) => `${d}/${f}`)).sort();
  assert.deepEqual(files.map((f) => f.name).sort(), shipped);
});
test("security review: tool results", () => {
  const d = data("site-review");
  says("site-security-review", `${d.rules} public rules`, `${d.before} security warnings`, ...d.mutation.map((m) => `${pct(m.after[0] / m.after[1])} of ${m.after[1]}`));
  const places = ["js", "workbench"].flatMap((dir) => fs.readdirSync(path.join(__dirname, "..", dir)).filter((f) => f.endsWith(".js")).map((f) => fs.readFileSync(path.join(__dirname, "..", dir, f), "utf8")));
  const writes = places.reduce((s, t) => s + (t.match(/\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML\(/g) || []).length, 0);
  assert.equal(writes, 2, "one in the guard, and one in the live check that is meant to be refused");
});
