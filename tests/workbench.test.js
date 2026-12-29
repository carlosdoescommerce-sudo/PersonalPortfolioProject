const test = require("node:test");
const assert = require("node:assert");
const FILES = require("../workbench/records.js");
const WORKED = require("../workbench/worked.js");
const T = require("../workbench/tradecraft.js");

test("workbench: four cases, nine records each, with no problems in the data", () => {
  assert.deepEqual(Object.keys(FILES), ["payment", "handoff", "radio", "request"]);
  for (const [key, file] of Object.entries(FILES)) {
    assert.equal(file.records.length, 9, key);
    assert.deepEqual(T.auditFile(file), [], key);
  }
});

test("workbench: the audit catches bad data", () => {
  const bad = structuredClone(FILES.payment);
  bad.records[0].event = "2026-11-14T10:00";
  bad.records[0].cites = [9];
  assert.ok(T.auditFile(bad).some(p => p.includes("filed before it happened")));
  assert.ok(T.auditFile(bad).some(p => p.includes("filed later")));
});

test("workbench: nobody holds two jobs and booking numbers are unique", () => {
  const people = Object.values(FILES).flatMap(f => f.people).filter(p => /Booking/.test(p.role));
  const numbers = people.map(p => p.role.match(/Booking (\d+)/)[1]);
  assert.equal(new Set(numbers).size, numbers.length);
  const authors = Object.values(FILES).flatMap(f => f.records.map(r => r.author));
  const jobs = {};
  for (const a of authors) {
    const m = a.match(/^(.*?)\s*([A-Z][a-z]+ [A-Z][a-z]+)$/);
    if (m) (jobs[m[2]] ??= new Set()).add(m[1]);
  }
  for (const [name, set] of Object.entries(jobs)) assert.equal(set.size, 1, name);
});

test("workbench: what was on file at 07:00 when the $160 total was written", () => {
  const r = FILES.payment.records;
  assert.deepEqual(T.onFile(r, "2026-11-13T07:00"), [1, 3]);
  assert.deepEqual(T.onFile(r, "2026-11-13T14:00"), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

test("workbench: citations are followed all the way back", () => {
  assert.deepEqual(T.ancestors(FILES.payment.records, 5), [1, 3]);
  assert.deepEqual(T.ancestors(FILES.handoff.records, 8), [1, 2, 3, 4, 6]);
});

test("workbench: documents that repeat one origin count once", () => {
  const r = FILES.payment.records;
  assert.equal(T.separateOrigins(r, [2, 4]).size, 1);
  assert.equal(T.separateOrigins(r, [1, 6]).size, 1);
  assert.equal(T.separateOrigins(r, [1, 2, 9]).size, 3);
});

test("workbench: the chart draws a line only where the record names the thing", () => {
  const m = T.mentions(FILES.payment);
  assert.ok(!m[7].some(([name]) => name === "Elias Vela"), "the meal slip doesn't name Vela");
  assert.deepEqual(m[3].find(([name]) => name === "Elias Vela"), ["Elias Vela", "index"]);
});

test("workbench: scoring counts conflicts, not support", () => {
  const marks = ["CI", "CI", "IC"].map(x => [...x]);
  assert.deepEqual(T.scoreBoard(marks, 2), { totals: [1, 2], least: [0] });
  assert.deepEqual(T.pivotal(marks, 2), [1, 2]);
  assert.equal(T.isDiagnostic([..."CC"]), false);
});

test("workbench: worked boards rule out the wrong answer and leave the payment motive open", () => {
  const least = key => T.scoreBoard(WORKED[key].marks.map(x => [...x]), 3).least;
  assert.deepEqual(least("payment"), [1, 2]);
  assert.deepEqual(least("handoff"), [1]);
  assert.deepEqual(least("radio"), [1]);
  assert.deepEqual(least("request"), [1]);
});

test("workbench: worked examples are complete and pass the same checks as a user's brief", () => {
  for (const [key, w] of Object.entries(WORKED)) {
    assert.equal(w.ratings.length, 9);
    assert.equal(w.marks.length, 9);
    for (const [a, b, why] of w.ratings) assert.ok(T.RELIABILITY[a] && T.CREDIBILITY[b] && why.length > 20);
    for (const row of w.marks) assert.match(row, /^[CNI]{3}$/);
    const work = { reviews: Object.fromEntries(w.ratings.map((r, i) => [i + 1, r])), findings: w.findings, brief: w.brief };
    assert.deepEqual(T.checkBrief(work, FILES[key]), [], key);
  }
});

test("workbench: the brief check catches common mistakes", () => {
  const r = FILES.payment.records, base = { kind: "judgment", likelihood: "likely", limit: "x", conf: "High" };
  assert.ok(T.checkFinding({ ...base, text: "a", sources: [2, 4] }, r).some(n => n.includes("one origin")));
  assert.ok(T.checkFinding({ ...base, text: "a", sources: [2, 4] }, r).some(n => n.includes("single origin")));
  assert.ok(T.checkFinding({ ...base, text: "We have high confidence it is likely", sources: [1, 2] }, r).some(n => n.includes("ICD 203")));
  assert.ok(T.checkFinding({ ...base, kind: "fact", text: "He likely paid", sources: [1, 2] }, r).some(n => n.includes("judgment")));
  assert.ok(T.checkFinding({ ...base, likelihood: "", text: "a", sources: [1, 2] }, r).some(n => n.includes("how likely")));
});

test("workbench: ICD 203 ranges run from 1 to 99 without gaps", () => {
  const ranges = Object.values(T.LIKELIHOOD);
  assert.equal(ranges[0][0], 1);
  assert.equal(ranges.at(-1)[1], 99);
  for (let i = 1; i < ranges.length; i++) assert.equal(ranges[i][0], ranges[i - 1][1]);
});

test("workbench: time spans", () => {
  assert.equal(T.span(14), "14 min");
  assert.equal(T.span(95), "1 h 35 min");
  assert.equal(T.when("2026-11-12T18:05"), "12 Nov 18:05");
  assert.equal(T.span(T.minutes("2026-11-19T08:40") - T.minutes("2026-11-15T14:05")), "3 d 18 h");
});
