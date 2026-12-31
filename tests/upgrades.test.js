// Tests for the parts added in the second round: proofs, seals, paths, habits, hunts and safe page writes.
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const data = (n) => require(`../data/${n}.json`);

test("attack paths: the smallest sets of fixes match the logic solver", () => {
  const A = require("../js/attack-paths.js");
  const tidy = (sets) => sets.map((s) => [...s].sort().join()).sort();
  assert.deepEqual(tidy(A.smallestSets()), tidy(data("attack-paths").everyRoute));
  assert.deepEqual(tidy(A.smallestSets(A.ROUTES.filter((r) => r.seen))), tidy(data("attack-paths").thisCase));
  assert.equal(A.ROUTES.length, 8);
  assert.equal(A.open([]).length, 8);
  assert.equal(A.open(["mfa"]).filter((r) => r.seen).length, 0);
  assert.equal(A.open(["mfa"]).length, 5);
  for (const set of A.smallestSets()) for (const fix of set) assert.ok(A.open(set.filter((x) => x !== fix)).length > 0, "every fix in a set is needed");
});
test("attack flow file: every link points at something in the file", () => {
  const { objects } = data("red-river-attack-flow");
  const ids = new Set(objects.map((o) => o.id));
  objects.forEach((o) => Object.entries(o).filter(([k]) => k.endsWith("_refs")).forEach(([, list]) => list.forEach((id) => assert.ok(ids.has(id), id))));
  assert.equal(objects.filter((o) => o.type === "attack-action").length, 8);
});

test("habits: scores match the Python version and known pairs are not a surprise", () => {
  const H = require("../js/habits.js");
  const m = H.learn(data("program-habits"));
  assert.equal(m.total, 15093);
  assert.equal(H.name("C:\\Program Files\\App\\setup-12.4.1.exe"), "setup-#.exe");
  assert.deepEqual(["C:\\Windows\\System32\\a.exe", "C:\\Windows\\Temp\\a.exe", "C:\\Windows\\a.exe", "C:\\Users\\x\\a.exe", "D:\\a.exe", "C:\\ProgramData\\a.exe"].map(H.place), ["windows", "temp", "windows", "user", "other", "programs"]);
  const s = "C:\\Windows\\System32\\";
  assert.ok(m.surprise(`${s}services.exe`, `${s}svchost.exe`) < 1);
  assert.ok(m.surprise(`${s}svchost.exe`, `${s}mshta.exe`) > 20);
  assert.equal(m.seen(`${s}services.exe`, `${s}svchost.exe`), 792);
});

test("sealed log: SHA-256 is right and any change shows", () => {
  const T = require("../workbench/tradecraft.js");
  for (const text of ["", "abc", "Rated record 4", "ñ é “quotes”", "x".repeat(200)]) assert.equal(T.sha256(text), crypto.createHash("sha256").update(text).digest("hex"));
  let log = [];
  ["one", "two", "three"].forEach((t, i) => { log = T.addLine(log, t, `2026-10-0${i + 1}`); });
  assert.equal(T.checkLog(log).ok, true);
  assert.equal(T.checkLog(log.map((l) => (l.n === 2 ? { ...l, text: "TWO" } : l))).line, 2);
  assert.equal(T.checkLog(log.map((l) => (l.n === 1 ? { ...l, at: "2026-10-09" } : l))).line, 1);
  assert.equal(T.checkLog(log.filter((l) => l.n !== 2)).ok, false);
});
test("agreement: weighted kappa on cases worked out by hand", () => {
  const { agreement } = require("../workbench/tradecraft.js");
  assert.equal(agreement([[0, 0], [1, 1], [2, 2]], 3).kappa, 1);
  assert.equal(agreement([[0, 0], [0, 1], [1, 0], [1, 1]], 2).kappa, 0);
  assert.equal(agreement([[0, 1], [1, 0]], 2).kappa, -1);
  assert.equal(agreement([[1, 1], [1, 1]], 3).kappa, null);
});

test("safe page text: ordinary markup passes and anything that could run is refused", () => {
  const { check } = require("../workbench/safe-html.js");
  for (const ok of ["plain text", '<p class="k">a &lt;b&gt;</p>', '<a href="reports.html?case=radio&amp;s=2">x</a>', '<i style="left:4.5%;width:12%"></i>', '<input type="checkbox" checked>', '<img src="mark.svg" alt="">', '<a href="#top-2">x</a>', '<a href="#">x</a>', '<a href="reports.html">x</a>', '<a href="reports.html?a=&amp;quot;x">x</a>', '<a href="reports.html#r-4">x</a>', '<a href="../projects.html">x</a>', '<a href="https://www.fbi.gov/a-b/c.jpg/view">x</a>', '<i style="top:-3%;height:40.5%;"></i>', "<p  class=\"k\"\n id=\"a\">a</p>", "<br/>", '<input type="radio" value="">']) assert.equal(check(ok), ok);
  for (const bad of ["<script>alert(1)</script>", "<img src=x onerror=alert(1)>", '<img src="x.png" alt="">', '<p onclick="x()">a</p>', '<a href="javascript:alert(1)">x</a>', '<a href="java&#115;cript:alert(1)">x</a>', '<a href="//evil.example">x</a>', '<a href="https://www.fbi.gov.evil.example/">x</a>',
    "<iframe></iframe>", '<svg onload="x()"></svg>', '<p style="background:url(x)">a</p>', "<p", "a < b", "<!-- x -->", '<input type="image" src="x">', "<style>a{}</style>",
    // Each of these gets through if one end of a pattern is left open. Changing the code on purpose found that no test covered them.
    '<a href="javascript:alert(1)//reports.html">x</a>', '<a href="reports.html:evil">x</a>', '<a href="javascript:x#top">x</a>', '<a href="#a b">x</a>', '<a href="REPORTS.html">x</a>', '<a href="../a b">x</a>', '<a href="reports.html?a=&quot;x">x</a>',
    '<img src="https://evil.example/mark.svg" alt="">', '<img src="mark.svg?x" alt="">', '<i style="color:red;left:1%"></i>', '<i style="left:1%;color:red"></i>', '<input type="xtext">', '<input type="textarea">', "<p  class=k>a</p>"]) assert.throws(() => check(bad), TypeError, bad);
});

test("Bayes board: shared sources stand or fall together", () => {
  const A = require("../js/ach-math.js");
  const item = (marks, source) => ({ marks, trust: 2, source });
  const total = (p) => p.reduce((a, b) => a + b, 0);
  const apart = A.posterior([item(["C", "I"]), item(["C", "I"])], 2);
  const together = A.posterior([item(["C", "I"], "x"), item(["C", "I"], "x")], 2);
  assert.ok(Math.abs(total(apart) - 1) < 1e-12 && Math.abs(total(together) - 1) < 1e-12);
  assert.ok(apart[0] > together[0], "one source twice counts for less than two sources");
  const next = A.checkFirst([item(["C", "I"]), item(["N", "N"])], 2);
  assert.ok(next[0].gain > next[1].gain && next[1].gain < 1e-12, "an item that points nowhere is not worth checking");
});

test("readiness: a finished degree is never worse than three years of college", () => {
  const R = require("../js/readiness.js");
  for (const role of Object.values(R.ROLES)) for (const field of ["yes", "unsure", "no"]) {
    const at = (school) => R.check(role, { school, field, full: 0, part: 0, certificate: "no" }).generous.short;
    assert.ok(at("bachelor") <= at("three"));
  }
  const p = data("readiness-proofs");
  assert.deepEqual([p.brokenNow, p.agree], [0, p.grid]);
});
test("readiness: questions, changes and routes for each kind of person", () => {
  const R = require("../js/readiness.js");
  const ask = (p, role = "analyst") => R.check(R.ROLES[role], { school: "bachelor", field: "yes", full: 0, part: 0, certificate: "no", ...p }).questions.map((q) => q.split(" ").slice(0, 4).join(" "));
  assert.deepEqual(ask({}), []);
  assert.deepEqual(ask({ field: "unsure" }), ["Does my major count"]);
  assert.deepEqual(ask({ field: "no" }), ["Can my work experience"]);
  assert.deepEqual(ask({ school: "three" }), ["Does college credit without"]);
  assert.deepEqual(ask({ school: "none", field: "unsure" }), []);
  assert.deepEqual(ask({ certificate: "planned" }), ["Which certificates count? IACA"]);
  assert.deepEqual(ask({ certificate: "planned" }, "associate"), []);
  assert.deepEqual(ask({ school: "master", certificate: "yes" }), ["Do a master’s degree"]);
  assert.deepEqual(ask({ part: 2 }), ["How do you count", "Does my work count"]);
  assert.deepEqual(ask({ full: 2, part: 2 }), ["Does my work count"]);
  const labels = (p) => R.whatIf(R.ROLES.analyst, { school: "bachelor", field: "yes", full: 0, part: 0, certificate: "no", ...p }).map((w) => [w.label.split(" ")[0], w.saved]);
  assert.deepEqual(labels({}), [["One", 1], ["Earn", 1], ["Finish", 2]]);
  assert.deepEqual(labels({ school: "none" }), [["One", 1], ["Finish", 4], ["Earn", 1], ["Finish", 6]]);
  assert.deepEqual(labels({ school: "master", certificate: "yes" }), [["One", 0]]);
  const routes = R.routes(R.ROLES.senior, { school: "bachelor", field: "yes", full: 1, part: 0, certificate: "no" }).map((r) => [r.ids.join("+"), r.work]);
  assert.deepEqual(routes, [["master", 1], ["certificate", 2], ["", 3]]);
});

test("readiness: every combination agrees with the rules written a second way", () => {
  const R = require("../js/readiness.js");
  const years = { none: 0, one: 1, associate: 2, three: 3, bachelor: 4, master: 4 };
  const rule = { associate: [0, 0, 0], analyst: [2, 2, 1], senior: [4, 2, 1] };
  let checked = 0;
  for (const [key, [work, masters, cert]] of Object.entries(rule)) for (const school of Object.keys(years)) for (const field of ["yes", "unsure", "no"]) for (const certificate of ["yes", "no"]) for (const full of [0, 1, 3.5]) for (const part of [0, 2]) {
    const read = (generous) => {
      const listed = field === "yes" || (generous && field === "unsure");
      const inSchool = years[school] === 4 && listed ? 0 : 4 - (generous ? Math.min(3, years[school]) : 0);
      const m = school === "master" && listed ? masters : 0; const c = certificate === "yes" ? cert : 0;
      const atWork = Math.max(0, work - (generous ? m + c : Math.max(m, c)));
      return { school: inSchool, work: atWork, short: Math.max(0, inSchool + atWork - full - (generous ? part : 0)), credit: Math.min(work, generous ? m + c : Math.max(m, c)) };
    };
    const got = R.check(R.ROLES[key], { school, field, certificate, full, part });
    for (const way of ["careful", "generous"]) { const want = read(way === "generous"); assert.deepEqual({ school: got[way].school, work: got[way].work, short: got[way].short, credit: got[way].credit }, want, JSON.stringify([key, school, field, certificate, full, part, way])); }
    assert.equal(got.verdict, got.careful.short === 0 ? "meets" : got.generous.short === 0 ? "ask" : "short");
    checked += 1;
  }
  assert.equal(checked, 3 * 6 * 3 * 2 * 3 * 2);
});

test("KQL: newer operators", () => {
  const Kql = require("../js/kql.js");
  const T = { Nums: [{ n: 1, g: "a" }, { n: 2, g: "a" }, { n: 5, g: "b" }] };
  const rows = (q) => Kql.execute(q, T).rows;
  assert.deepEqual(rows("Nums | summarize arg_max(n, *) by g | order by g asc"), [{ g: "a", n: 2 }, { g: "b", n: 5 }]);
  assert.deepEqual(rows("print x = dynamic([1,2,3]) | mv-expand x to typeof(long) | summarize sum(x)"), [{ sum_x: 6 }]);
  assert.deepEqual(rows('datatable(t:string)["a has whole-word"] | where t has_any ("whole", "zzz") and t !has "wor"').length, 1);
  assert.deepEqual(rows("Nums | order by n asc | extend d = n - prev(n)").map((r) => r.d), [null, 1, 3]);
  assert.deepEqual(rows("let f = (x:long, k:long = 10) { x * k }; print a = f(4), b = f(2, 3)"), [{ a: 40, b: 6 }]);
  assert.deepEqual(rows("Nums | union (Nums | where n == 5) | count"), [{ Count: 4 }]);
  assert.deepEqual(rows('print t = "user=bob ip=10.0.0.7" | parse t with "user=" who " ip=" ip | project who, ip'), [{ who: "bob", ip: "10.0.0.7" }]);
  assert.deepEqual(rows("print a = 7 / 2, b = 7 / 2.0, c = -7 % 5"), [{ a: 3, b: 3.5, c: 3 }]);
  assert.deepEqual(rows('print a = ipv4_is_private("10.1.1.1"), b = ipv4_is_in_range("192.0.2.9", "192.0.2.0/24")'), [{ a: true, b: true }]);
  assert.deepEqual(Kql.unsupported("Nums | extend x = geo_info_from_ip_address(g), y = strlen(g)"), ["geo_info_from_ip_address"]);
  assert.throws(() => rows("Nums | extend x = prev(n) | where prev(n) > 1"), /works inside extend/);
});
test("hunting queries find the stolen account, the tunnel and the spray", () => {
  const Kql = require("../js/kql.js");
  const tables = require("../js/soc-data.js");
  const { HUNTS } = require("../js/detections.js");
  const run = (id) => Kql.execute(HUNTS.find((h) => h.id === id).query, tables).rows;
  assert.deepEqual([run("newplace")[0].UserPrincipalName, run("newplace")[0].NoMfa], ["n.grady@redriver.example", true]);
  assert.equal(run("baseline")[0].IPAddress, "203.0.113.44");
  assert.ok(run("rhythm").slice(0, 2).some((r) => r.Domain === "sync-cdn.example"));
  assert.equal(run("story")[1].What, "New-InboxRule x1");
});
test("role match: 17 of 22 outside jobs land in the top three", () => {
  const R = require("../js/role-match.js");
  const nice = data("nice-2.2.0"); const outside = data("role-match-outside");
  const index = R.indexRoles(nice);
  const places = Object.entries(outside.jobs).map(([soc, job]) => { const order = R.rank(index, job.tasks.join(" . "), "tfidf").map((x) => nice.roles[x.i][0]); return Math.min(...outside.answers[soc].map((c) => order.indexOf(c))); });
  assert.deepEqual([places.length, places.filter((p) => p < 3).length, places.filter((p) => p === 0).length], [22, 17, 12]);
});
