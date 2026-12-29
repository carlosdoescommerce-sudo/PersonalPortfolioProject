const test = require("node:test");
const assert = require("node:assert");
const { ROLES, SCHOOL, check, whatIf } = require("../js/readiness.js");
const base = { school: "none", field: "yes", full: 0, part: 0, certificate: "no" };
const short = (role, p) => check(ROLES[role], { ...base, ...p }).careful.short;

test("readiness: cases read straight from the analyst posting", () => {
  assert.equal(short("analyst", { school: "bachelor", full: 2 }), 0);
  assert.equal(short("analyst", { school: "bachelor" }), 2);
  assert.equal(short("analyst", { full: 6 }), 0, "four years for the degree plus two of experience");
  assert.equal(short("analyst", { full: 5 }), 1);
  assert.equal(short("analyst", { school: "master" }), 0, "a master's replaces the two years");
  assert.equal(short("analyst", { school: "bachelor", certificate: "yes", full: 1 }), 0);
});

test("readiness: associate and senior postings", () => {
  assert.equal(short("associate", { school: "bachelor" }), 0);
  assert.equal(short("associate", { full: 4 }), 0);
  assert.equal(short("associate", { full: 3, certificate: "yes" }), 1, "the associate posting has no certificate credit");
  assert.equal(short("senior", { school: "bachelor" }), 4);
  assert.equal(short("senior", { school: "master", full: 2 }), 0);
});

test("readiness: a master's and a certificate only add up in the generous reading", () => {
  const r = check(ROLES.senior, { ...base, school: "master", certificate: "yes", full: 1 });
  assert.equal(r.careful.short, 1);
  assert.equal(r.generous.short, 0);
  assert.equal(r.verdict, "ask");
  assert.ok(r.questions.some(q => q.includes("add up")));
});

test("readiness: Reserve time is a question, not an answer", () => {
  const r = check(ROLES.analyst, { ...base, school: "bachelor", part: 3 });
  assert.equal(r.careful.short, 2);
  assert.equal(r.generous.short, 0);
  assert.ok(r.questions.some(q => q.includes("Reserve")));
});

test("readiness: across every combination, more never hurts and careful is never easier than generous", () => {
  const order = Object.keys(SCHOOL);
  let checked = 0;
  for (const role of Object.values(ROLES)) for (const school of order) for (const field of ["yes", "unsure", "no"])
    for (const certificate of ["no", "planned", "yes"]) for (let full = 0; full <= 9; full++) for (const part of [0, 3]) {
      const p = { school, field, certificate, full, part }, r = check(role, p);
      assert.ok(r.careful.short >= r.generous.short, JSON.stringify(p));
      assert.ok(r.careful.short >= 0 && Number.isFinite(r.careful.short));
      assert.ok(check(role, { ...p, full: full + 1 }).careful.short <= r.careful.short);
      for (const w of whatIf(role, p)) assert.ok(w.then <= w.now, w.label + JSON.stringify(p));
      checked++;
    }
  assert.equal(checked, 3 * 6 * 3 * 3 * 10 * 2);
});
