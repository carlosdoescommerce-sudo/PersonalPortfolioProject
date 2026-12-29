const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const Endpoint = require("../js/endpoint.js");
const Sigma = require("../js/sigma.js");
const rules = require("../js/sigma-rules.js");
const log = require("../data/endpoint-log.json");
const Pcap = require("../js/pcap.js");

const find = (name) => rules.find((r) => r.name === name).rule;
const hosts = (name) => [...new Set(Sigma.run(find(name), log).map((e) => e.host))].sort();
const flat = (nodes) => nodes.flatMap((n) => [n, ...flat(n.children)]);

test("encoded commands decode as UTF-16", () => {
  const text = "& 'C:\\Tools\\é.ps1'";
  const command = `powershell -enc ${Buffer.from(text, "utf16le").toString("base64")}`;
  assert.equal(Endpoint.decodeCommand(command), text);
  assert.equal(Endpoint.decodeCommand("notepad.exe"), null);
});

test("unique IDs give the right parent and process numbers do not", () => {
  const parentOf = (by) => flat(Endpoint.tree(log, "RR-WS34", by)).find((n) => n.children.some((c) => /schtasks\.exe \/Create/.test(c.event.command))).event.image;
  assert.match(parentOf("guid"), /powershell\.exe$/);
  assert.match(parentOf("pid"), /notepad\.exe$/);
});

test("no process is lost when the tree is built", () => {
  for (const by of ["guid", "pid"]) assert.equal(flat(Endpoint.tree(log, "RR-WS34", by)).length, log.filter((e) => e.host === "RR-WS34" && e.event === 1).length);
});

test("the pairs seen on one PC are all from the attack", () => {
  const rare = Endpoint.stack(log).filter((p) => p.hosts.size === 1);
  assert.equal(rare.length, 4);
  assert.ok(rare.every((p) => p.first.host === "RR-WS34" && p.first.time >= "2026-10-16 09:52:18"));
});

test("Sigma modifiers", () => {
  const event = { image: "C:\\Windows\\cmd.exe", command: "cmd /C one two" };
  assert.ok(Sigma.selection({ "Image|endswith": "\\CMD.exe" }, event));
  assert.ok(Sigma.selection({ "CommandLine|contains|all": ["one", "two"] }, event));
  assert.ok(!Sigma.selection({ "CommandLine|contains|all": ["one", "three"] }, event));
  assert.ok(Sigma.selection({ "CommandLine|contains": ["three", "two"] }, event));
  assert.ok(!Sigma.selection({ "ParentImage|endswith": "x" }, event));
  assert.throws(() => Sigma.selection({ Imagee: "x" }, event), /not in this log/);
});

test("Sigma conditions", () => {
  const seen = { a: true, b: false, sel_1: true, sel_2: false };
  assert.equal(Sigma.condition("a and not b", seen), true);
  assert.equal(Sigma.condition("b or a and b", seen), false);
  assert.equal(Sigma.condition("(b or a) and a", seen), true);
  assert.equal(Sigma.condition("1 of sel_*", seen), true);
  assert.equal(Sigma.condition("all of sel_*", seen), false);
  assert.throws(() => Sigma.condition("a and c", seen), /does not exist/);
  assert.throws(() => Sigma.condition("(a or b", seen), /not closed/);
});

test("Sigma rules find the right PCs", () => {
  assert.deepEqual(hosts("double-extension-shortcut"), ["RR-WS34", "RR-WS45"]);
  for (const name of ["hidden-encoded-powershell", "task-from-user-folder", "powershell-dns-outside"]) assert.deepEqual(hosts(name), ["RR-WS34"], name);
  assert.equal(hosts("any-encoded-powershell").length, 8);
});

test("the endpoint log and the packet capture list the same lookups", () => {
  const file = fs.readFileSync(path.join(__dirname, "../data/dns-lab.pcap"));
  const { packets } = Pcap.readPcap(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
  const tunnel = Pcap.profile(packets).find((g) => g.domain === "sync-cdn.example");
  const logged = log.filter((e) => e.event === 22 && e.status === 0 && e.query.endsWith("sync-cdn.example"));
  assert.equal(logged.length, 130);
  assert.equal(tunnel.unique, new Set(logged.map((e) => e.query)).size);
  const labels = logged.map((e) => e.query.split(".")[0]).sort();
  const data = Pcap.rebuild ? labels.map((l) => l.slice(4)).join("") : "";
  assert.ok(data.length > 6000);
  assert.equal(logged[0].time.slice(0, 19), "2026-10-16 10:12:00");
});
