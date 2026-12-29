// Every time and count in the incident report is looked up in the raw logs.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = (file) => fs.readFileSync(path.join(__dirname, "..", file));
const { SigninLogs, OfficeActivity } = require("../js/soc-data.js");
const Pcap = require("../js/pcap.js");
const endpoint = require("../data/endpoint-log.json");

const page = read("red-river-report.html").toString();
const text = page.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const ATTACKER = "203.0.113.44";
const DAY = { "2026-10-15": "Thu", "2026-10-16": "Fri", "2026-10-18": "Sun" };
const stamp = (t) => { const iso = new Date(t).toISOString(); return `${DAY[iso.slice(0, 10)]} ${iso.slice(11, 19)}`; };
const local = (t) => `${DAY[t.slice(0, 10)]} ${t.slice(11, 19)}`;
const says = (words) => assert.ok(text.includes(words), `the report should say "${words}"`);

const spray = SigninLogs.filter((r) => r.IPAddress === ATTACKER);
const cloud = OfficeActivity.filter((r) => r.ClientIP === ATTACKER);
const success = spray.find((r) => r.ResultType === "0");
const isDownload = (r) => r.Operation === "FileDownloaded";
const raw = read("data/dns-lab.pcap");
const packets = Pcap.readPcap(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
const tunnel = packets.packets.filter((p) => p.dns && !p.dns.response && p.dns.questions.some((q) => q.name.endsWith("sync-cdn.example")));

test("sign-in steps match the log", () => {
  says(`${stamp(spray[0].TimeGenerated)} Password spray starts from ${ATTACKER}`);
  const failed = new Set();
  const fifth = spray.find((r) => r.ResultType !== "0" && failed.add(r.UserPrincipalName).size === 5);
  says(`${stamp(fifth.TimeGenerated)} Fifth account fails`);
  says(`${stamp(success.TimeGenerated)} n.grady’s password works`);
  assert.equal(success.AuthenticationRequirement, "singleFactorAuthentication");
  assert.equal(new Set(spray.map((r) => r.UserPrincipalName)).size, 19);
  says("19 accounts tried from one address");
  const later = SigninLogs.filter((r) => r.UserPrincipalName === success.UserPrincipalName && r.TimeGenerated > success.TimeGenerated && r.IPAddress !== ATTACKER);
  assert.equal(later.length, 4);
  assert.ok(later.every((r) => r.AuthenticationRequirement === "singleFactorAuthentication"));
  says(`${stamp(later.at(-1).TimeGenerated)} n.grady’s account signs in from the office`);
});

test("cloud steps match the log", () => {
  says(`${stamp(cloud.find((r) => /InboxRule/.test(r.Operation)).TimeGenerated)} New inbox rule`);
  const files = cloud.filter(isDownload);
  assert.equal(files.length, 31);
  assert.ok(files.some((r) => /customers\.csv/.test(r.OfficeObjectId)));
  says(`${stamp(files[0].TimeGenerated)} 31 files downloaded in about nine minutes`);
  assert.equal(Math.round((files.at(-1).TimeGenerated - files[0].TimeGenerated) / 60000), 9);
  says(`${stamp(cloud.find((r) => /\.lnk/.test(r.OfficeObjectId)).TimeGenerated)} Disguised shortcut uploaded`);
});

test("endpoint steps match the log", () => {
  const synced = endpoint.filter((e) => e.event === 11 && /\.pdf\.lnk$/.test(e.target));
  assert.deepEqual(synced.map((e) => e.host), ["RR-WS34", "RR-WS45"]);
  says(`${local(synced[0].time)} The shortcut syncs to RR-WS34, and to RR-WS45 at ${synced[1].time.slice(11, 19)}`);
  const start = endpoint.find((e) => e.host === "RR-WS34" && e.event === 1 && /powershell/i.test(e.image) && e.user === "n.grady");
  says(`${local(start.time)} n.grady opens it`);
  const task = endpoint.find((e) => e.event === 1 && /schtasks\.exe.*\/Create/i.test(e.command) && e.host === "RR-WS34");
  says(`${local(task.time)} Scheduled task`);
  says("Endpoint log 323 events");
  assert.equal(endpoint.length, 323);
  assert.equal(new Set(endpoint.map((e) => e.host)).size, 8);
});

test("network steps match the capture", () => {
  assert.equal(packets.total, 1152);
  assert.equal(tunnel.length, 130);
  says("First of 130 DNS lookups to sync-cdn.example");
  const clock = (p) => new Date(p.time * 1000).toISOString().slice(11, 19);
  says(`Fri ${clock(tunnel[0])}`);
  says(`Fri ${clock(tunnel.at(-1))} Last lookup`);
});

test("the four intervals are worked out from the logs", () => {
  const failed = new Set();
  const fifth = spray.find((r) => r.ResultType !== "0" && failed.add(r.UserPrincipalName).size === 5);
  const opened = Date.parse("2026-10-16T09:52:18Z");
  const gap = (a, b) => { const s = Math.floor((b - a) / 1000); return s >= 3600 ? `${Math.floor(s / 3600)}h ${Math.floor(s % 3600 / 60)}m` : `${Math.floor(s / 60)}m ${s % 60}s`; };
  says(`First attempt to break-in ${gap(spray[0].TimeGenerated, success.TimeGenerated)}`);
  says(`Break-in to first data out ${gap(success.TimeGenerated, cloud.find(isDownload).TimeGenerated)}`);
  says(`Break-in to PC reached ${gap(success.TimeGenerated, opened)}`);
  says(`Warning time missed ${gap(fifth.TimeGenerated, success.TimeGenerated)}`);
});

test("the indicator file agrees with the report", () => {
  const rows = read("data/red-river-indicators.csv").toString().trim().split("\n").slice(1).map((l) => l.split(","));
  for (const [type, value, seen] of rows) {
    if (["ipv4", "domain", "email", "scheduled_task"].includes(type)) says(value);
    if (type !== "file_path" && type !== "sha256") assert.ok(text.includes(local(seen)), `${type} first seen ${seen}`);
  }
});
