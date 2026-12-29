const test = require("node:test");
const assert = require("node:assert");
const Text = require("../js/text-match.js");
const Role = require("../js/role-match.js");
const Search = require("../js/kb-search.js");
const nice = require("../data/nice-2.2.0.json");
const saved = require("../data/role-match-test.json");
const kb = require("../data/knowledge-base.json");
const audit = require("../data/kb-audit.json");

test("text: endings are trimmed so related words meet", () => {
  assert.deepEqual(new Set(["analyze", "analysis", "analyst", "analyzing"].map(Text.stem)).size, 1);
  assert.equal(Text.stem("reports"), Text.stem("reporting"));
  assert.deepEqual(Text.tokens("The analyst and the analysis"), ["analy", "analy"]);
});

test("text: a document matches itself best, and rare words outweigh common ones", () => {
  const docs = ["packet capture traffic report", "crime map report", "inmate housing report"];
  const index = Text.buildIndex(docs);
  docs.forEach((d, i) => { for (const m of Object.keys(Text.METHODS)) assert.equal(Text.rank(index, d, m)[0].i, i, m); });
  assert.ok(index.idf(Text.stem("packet")) > index.idf(Text.stem("report")));
});

test("nice: 42 roles, every statement present, intelligence roles gone", () => {
  assert.equal(nice.roles.length, 42);
  assert.equal(Object.keys(nice.tasks).length + Object.keys(nice.skills).length, 1517);
  for (const r of nice.roles) for (const id of r[3]) assert.ok(nice.tasks[id] || nice.skills[id], id);
  assert.ok(!nice.roles.some((r) => /all-source|cyberspace operations/i.test(r[1])));
});

test("role match: hiding a role's own tasks removes them from the index", () => {
  const small = { roles: nice.roles.slice(0, 6), tasks: nice.tasks, skills: nice.skills };
  const a = Role.hiddenTaskTest(small, { rounds: 2 }), b = Role.hiddenTaskTest(small, { rounds: 2 });
  assert.deepEqual(a, b, "same seed, same answer");
  assert.equal(a.tfidf.trials, 12);
});

test("role match: saved test matches what the page says", () => {
  const share = (m, k) => Math.round(100 * saved.eight[m][k] / saved.eight[m].trials);
  assert.deepEqual([share("tfidf", "first"), share("tfidf", "top3")], [38, 71]);
  assert.ok(share("tfidf", "first") > share("bm25", "first") && share("bm25", "first") > share("overlap", "first"));
  assert.equal(saved.eight.tfidf.trials, 840);
});

test("knowledge base: every link points at a page and the audit covers every topic page", () => {
  assert.equal(kb.pages.length, 32);
  assert.equal(kb.links.length, 309);
  for (const [a, b] of kb.links) assert.ok(kb.pages[a] && kb.pages[b] && a !== b);
  assert.deepEqual(audit.groups.flat().sort((a, b) => a - b), kb.pages.map((_, i) => i).filter((i) => !["home", "references"].includes(kb.pages[i].section)));
});

test("knowledge base: search scores match the page", () => {
  const ready = Search.prepare(kb.pages), scores = Search.evaluate(ready, kb.pages);
  assert.equal(Search.QUESTIONS.length, 30);
  assert.deepEqual(scores.map((s) => [s.way, s.first]), [["title", 7], ["tfidf", 16], ["bm25", 15], ["both", 16], ["plain", 18]]);
  for (const [, answers] of Search.QUESTIONS) for (const i of answers) assert.ok(kb.pages[i]);
});
