const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Pcap = require("../js/pcap.js");

const file = fs.readFileSync(path.join(__dirname, "../data/dns-lab.pcap"));
const buffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
const capture = Pcap.readPcap(buffer);
const groups = Pcap.profile(capture.packets);
const find = (client, domain) => groups.find((g) => g.client === client && g.domain === domain);

test("reads every packet", () => assert.deepEqual([capture.total, capture.packets.length, capture.skipped], [1152, 1152, 0]));
test("matches the values Scapy gives (analysis/verify_dns.py)", () => {
  const t = find("192.0.2.34", "sync-cdn.example");
  assert.deepEqual([t.count, t.unique, +t.labelLength.toFixed(2), +t.entropy.toFixed(3), t.txtShare, +t.gap.toFixed(2)], [130, 130, 51.75, 4.493, 1, 7.36]);
  const a = find("192.0.2.41", "avshield.example");
  assert.deepEqual([a.count, a.labelLength, +a.entropy.toFixed(3), a.txtShare], [96, 32, 3.598, 0]);
  assert.equal(+find("192.0.2.36", "redriver.example").failShare.toFixed(3), 0.875);
});
test("follows name compression in answers", () => {
  const reply = capture.packets.find((p) => p.dns.response && p.dns.answers.length);
  assert.equal(reply.dns.answers[0].name, reply.dns.questions[0].name);
});
test("rebuilds the stolen file", () => {
  const out = Pcap.rebuild(find("192.0.2.34", "sync-cdn.example").queries.map((q) => q.name));
  assert.deepEqual([out.chunks, out.missing, out.bytes, out.printable], [130, 0, 3880, 1]);
  assert.ok(out.text.startsWith("customer_id,company,region,credit_limit\n"));
  assert.equal(out.text.trim().split("\n").length, 111);
});
test("entropy of known strings", () => { assert.equal(Pcap.entropy("aaaa"), 0); assert.equal(Pcap.entropy("abcd"), 2); });
test("a pointer loop is refused, not followed forever", () => {
  const view = new DataView(new Uint8Array([0xc0, 0x00]).buffer);
  assert.throws(() => Pcap.readName(view, 0, 0), /pointer loop/);
});
test("damaged files fail cleanly", () => {
  assert.throws(() => Pcap.readPcap(new ArrayBuffer(5)), /too short/);
  assert.throws(() => Pcap.readPcap(new ArrayBuffer(64)), /not a pcap/);
  const cut = Pcap.readPcap(buffer.slice(0, 5000));
  assert.equal(cut.skipped, 1);
  const noisy = new Uint8Array(buffer.slice(0));
  for (let i = 40; i < noisy.length; i += 97) noisy[i] ^= 255;
  assert.doesNotThrow(() => { try { Pcap.readPcap(noisy.buffer); } catch (e) { if (!(e instanceof Error) || e instanceof RangeError) throw e; } });
});
