// The Real Attack Test page: its numbers come from the results file, and the results match the rule files.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const results = require("../data/real-attacks.json");
const root = path.join(__dirname, "..");
const page = fs.readFileSync(path.join(root, "real-attack-test.html"), "utf8").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ");
const folder = (round) => path.join(root, "detections/real-attacks", `round-${round}`);
const score = (collection, rules, measure = "any") => results.scores[collection].sets[rules][measure];
const wilson = (k, n, z = 1.959964) => {
  const p = k / n;
  const d = 1 + (z * z) / n;
  const m = (p + (z * z) / (2 * n)) / d;
  const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [m - h, m + h];
};

test("every collection has all its recordings", () => {
  const counts = [0, 1, 2].map((s) => results.recordings.filter((r) => r[0] === s).length);
  assert.deepEqual(counts, [114, 278, 150]);
  assert.match(page, /542 recordings/);
});

test("the scores add up from the list of recordings", () => {
  ["practice", "final", "third"].forEach((name, s) => {
    const list = results.recordings.filter((r) => r[0] === s);
    assert.equal(list.filter((r) => r[2].length).length, score(name, "round2")[0], name);
    assert.equal(list.filter((r) => r[3]).length, score(name, "round1")[0], name);
    assert.equal(list.filter((r) => r[4]).length, score(name, "public")[0], name);
    assert.equal(list.filter((r) => r[2].length || r[4]).length, results.overlap[name].together, name);
  });
});

test("the ranges are 95% Wilson intervals", () => {
  for (const { sets } of Object.values(results.scores)) for (const set of Object.values(sets)) for (const [k, n, low, high] of Object.values(set)) {
    const [a, b] = wilson(k, n);
    assert.ok(Math.abs(a - low) < 1e-3 && Math.abs(b - high) < 1e-3, `${k} of ${n}`);
  }
});

test("the page gives the same scores as the results file", () => {
  const says = (text) => assert.ok(page.includes(text), text);
  const percent = ([k, n]) => `${Math.round((k / n) * 100)}%`;
  says(`caught ${score("practice", "round1")[0]} of the 114 recordings it was written on (${percent(score("practice", "round1"))})`);
  says(`On 278 recordings from someone else it caught ${score("final", "round1")[0]} (${percent(score("final", "round1"))})`);
  says(`Version 2 caught ${score("third", "round2")[0]} of 150 in the third collection (${percent(score("third", "round2"))}`);
  says(`Version 1 would have caught ${score("third", "round1")[0]}.`);
  says(`${score("final", "public")[0]} of 278 (${percent(score("final", "public"))}) and ${score("third", "public")[0]} of 150 (${percent(score("third", "public"))})`);
  says(`named it in ${score("third", "round2", "named")[0]} of 150 (${percent(score("third", "round2", "named"))}), against ${score("third", "public", "named")[0]} for the public rules (${percent(score("third", "public", "named"))})`);
  const held = ["win11-client", "win11-client-2023", "win2022-ad", "win2022-0-20348-azure"].reduce((s, m) => s + results.noise.round1[m], 0);
  says(`raised ${held.toLocaleString("en-US")} alerts on four normal computers`);
  assert.equal(score("final", "older")[0], 0);
  const built = (score("practice", "round2")[0] + score("final", "round2")[0]) / (114 + 278);
  says(`Version 2 scored ${Math.round(built * 100)}% on what it was built from and ${percent(score("third", "round2"))} on what was new`);
  const broad = results.rules.map((r, i) => (r.caught[2] > 30 ? i : -1)).filter((i) => i >= 0);
  const without = results.recordings.filter((r) => r[0] === 2 && r[2].some((i) => !broad.includes(i))).length;
  assert.equal(broad.length, 2);
  says(`version 2 would drop to ${without} (${percent([without, 150])})`);
  says(`Two broad rules account for ${score("third", "round2")[0] - without} of the ${score("third", "round2")[0]}`);
  const a = results.scores.final.compare["round1 medium vs public medium"];
  const b = results.scores.third.compare["round2 medium vs public medium"];
  says(`${a.onlyFirst} against ${a.onlySecond}, and on the third ${b.onlyFirst} against ${b.onlySecond}`);
});

test("every rule in the results is a real file with the same title and level", () => {
  assert.equal(fs.readdirSync(folder(1)).length, 42);
  assert.equal(fs.readdirSync(folder(2)).length, 65);
  for (const rule of results.rules) {
    const text = fs.readFileSync(path.join(folder(2), `${rule.file}.yml`), "utf8");
    assert.equal(text.match(/^title: (.*)$/m)[1], rule.title);
    assert.equal(text.match(/^level: (.*)$/m)[1], rule.level);
    assert.deepEqual([...text.matchAll(/^- attack\.(t[\d.]+)$/gm)].map((m) => m[1].toUpperCase()).sort(), [...rule.techniques].sort(), rule.file);
  }
});

test("every rule has its own id, a description and known false alarms", () => {
  const ids = new Set();
  for (const round of [1, 2]) for (const file of fs.readdirSync(folder(round))) {
    const text = fs.readFileSync(path.join(folder(round), file), "utf8");
    const id = `${round} ${text.match(/^id: ([0-9a-f-]{36})$/m)[1]}`;
    assert.ok(!ids.has(id), file);
    ids.add(id);
    for (const part of ["description:", "logsource:", "detection:", "condition:", "falsepositives:", "level:"]) assert.ok(text.includes(part), `${file} has no ${part}`);
  }
});
