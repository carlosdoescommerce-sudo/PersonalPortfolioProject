// Packets built by hand, byte by byte, so each branch of the reader has a known answer.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Pcap = require("../js/pcap.js");

const u16 = (n) => [n >> 8 & 255, n & 255];
const u32 = (n) => [...u16(n >>> 16), ...u16(n & 65535)];
const name = (text) => [...text.split(".").flatMap((l) => [l.length, ...Buffer.from(l)]), 0];
const record = (type, data, ttl = 300) => [0xc0, 12, ...u16(type), 0, 1, ...u32(ttl), ...u16(data.length), ...data];
const dns = ({ id = 0x1234, flags = 0x8180, ask = "www.site.example", type = 1, answers = [] }) => [...u16(id), ...u16(flags), 0, 1, ...u16(answers.length), 0, 0, 0, 0, ...name(ask), ...u16(type), 0, 1, ...answers.flat()];
const udp = (from, to, body) => [...u16(from), ...u16(to), ...u16(body.length + 8), 0, 0, ...body];
const ip4 = (body, protocol = 17, options = 0) => [0x45 + options, 0, ...u16(20 + options * 4 + body.length), 0, 0, 0, 0, 64, protocol, 0, 0, 10, 1, 2, 3, 192, 0, 2, 53, ...Array(options * 4).fill(1), ...body];
const ip6 = (body) => [0x60, 0, 0, 0, ...u16(body.length), 17, 64, 0x20, 1, 0xd, 0xb8, ...Array(11).fill(0), 1, 0xfe, 0x80, ...Array(13).fill(0), 9, ...body];
const eth = (kind, body, tags = 0) => [...Array(12).fill(2), ...Array(tags).fill([0x81, 0, 0, 5]).flat(), ...u16(kind), ...body];
const read = (bytes) => Pcap.readFrame(Uint8Array.from(bytes));

test("every record type the reader knows", () => {
  const answers = [record(1, [192, 0, 2, 7], 65), record(28, [0x20, 1, 0xd, 0xb8, ...Array(11).fill(0), 1]), record(5, name("alias.site.example")), record(2, name("ns1.site.example")), record(12, name("host.site.example")),
    record(16, [3, ...Buffer.from("one"), 4, ...Buffer.from("-two")]), record(15, [0, 10, ...name("mx.example")])];
  const f = read(eth(0x0800, ip4(udp(53, 40000, dns({ answers })))));
  assert.deepEqual([f.source, f.target, f.sourcePort, f.targetPort], ["10.1.2.3", "192.0.2.53", 53, 40000]);
  assert.deepEqual([f.dns.id, f.dns.response, f.dns.recursion, f.dns.rcode], [0x1234, true, true, "NOERROR"]);
  assert.deepEqual(f.dns.answers.map((a) => [a.type, a.data]), [["A", "192.0.2.7"], ["AAAA", "2001:db8::1"], ["CNAME", "alias.site.example"], ["NS", "ns1.site.example"], ["PTR", "host.site.example"], ["TXT", "one-two"], ["MX", "14 bytes"]]);
  assert.deepEqual([f.dns.answers[0].ttl, f.dns.answers[1].ttl, f.dns.answers[0].name], [65, 300, "www.site.example"]);
});
test("queries, failures and unknown codes", () => {
  const code = (flags) => { const d = read(eth(0x0800, ip4(udp(5000, 53, dns({ flags }))))).dns; return [d.response, d.recursion, d.rcode]; };
  assert.deepEqual(code(0x0100), [false, true, "NOERROR"]);
  assert.deepEqual(code(0x8003), [true, false, "NXDOMAIN"]);
  assert.deepEqual(code(0x8009), [true, false, "9"]);
  assert.equal(read(eth(0x0800, ip4(udp(5000, 53, dns({ type: 10 }))))).dns.questions[0].type, "10");
});
test("VLAN tags, IPv6 and IPv4 options move the start of the data", () => {
  for (const tags of [0, 1, 2]) assert.equal(read(eth(0x0800, ip4(udp(5000, 53, dns({}))), tags)).dns.questions[0].name, "www.site.example");
  const six = read(eth(0x86dd, ip6(udp(5000, 53, dns({})))));
  assert.deepEqual([six.source, six.target, six.dns.questions[0].name], ["2001:db8::1", "fe80::9", "www.site.example"]);
  assert.equal(read(eth(0x0800, ip4(udp(5000, 53, dns({})), 17, 2))).udpStart, 14 + 28);
});
test("other traffic is ignored and broken DNS is refused", () => {
  assert.equal(read(eth(0x0806, Array(40).fill(0))), null, "ARP");
  assert.equal(read(eth(0x0800, ip4(udp(5000, 53, dns({})), 6))), null, "TCP");
  assert.equal(read(eth(0x0800, ip4(udp(5000, 443, dns({}))))), null, "another port");
  assert.equal(read([1, 2, 3]), null);
  const whole = eth(0x0800, ip4(udp(53, 5000, dns({ answers: [record(1, [192, 0, 2, 7])] }))));
  for (let cut = 43; cut < whole.length; cut += 1) assert.throws(() => read(whole.slice(0, cut)), Error, `cut at ${cut}`);
  assert.doesNotThrow(() => read(whole));
  const label = (bytes) => Pcap.readName(new DataView(Uint8Array.from(bytes).buffer), 0, 0);
  assert.throws(() => label([64, ...Array(70).fill(97)]), /bad label/);
  assert.throws(() => label([5, 97, 97]), /bad label/);
  assert.throws(() => label([0xc0]), /cut-off pointer/);
  assert.deepEqual(label([1, 97, 1, 98, 0, 99]), { name: "a.b", end: 5 });
});
test("capture files in both byte orders and both clocks", () => {
  const packet = eth(0x0800, ip4(udp(5000, 53, dns({}))));
  for (const [magic, little, per] of [[0xa1b2c3d4, false, 1e6], [0xa1b2c3d4, true, 1e6], [0xa1b23c4d, false, 1e9], [0xa1b23c4d, true, 1e9]]) {
    const n = (v) => (little ? u32(v).reverse() : u32(v));
    const file = Uint8Array.from([...n(magic), ...Array(16).fill(0), ...n(1), ...n(1000), ...n(per / 2), ...n(packet.length), ...n(packet.length), ...packet]);
    const c = Pcap.readPcap(file.buffer);
    assert.deepEqual([c.total, c.packets[0].time, c.packets[0].size], [1, 1000.5, packet.length]);
  }
  const wifi = Uint8Array.from([...u32(0xa1b2c3d4), ...Array(16).fill(0), ...u32(105)]);
  assert.throws(() => Pcap.readPcap(wifi.buffer), /Ethernet/);
  assert.throws(() => Pcap.readPcap(Uint8Array.from([0x0a, 0x0d, 0x0d, 0x0a, ...Array(30).fill(0)]).buffer), /pcapng/);
});
test("base32 and rebuilding", () => {
  assert.deepEqual(Pcap.base32Bytes("nbswy3dp"), [...Buffer.from("hello")]);
  assert.equal(Pcap.base32Bytes("a1"), null);
  const out = Pcap.rebuild(["0002mzxw6.x.example", "0000nbsq.x.example", "www.x.example"]);
  assert.deepEqual([out.chunks, out.missing, out.text], [2, 1, "hefoo".replace("hefoo", "he" + "foo")]);
});

const load = (f) => { const b = fs.readFileSync(path.join(__dirname, "../data", `${f}.pcap`)); return Pcap.profile(Pcap.readPcap(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)).packets); };
test("four real tunnels: the first rule finds one, the volume rule finds all, ordinary DNS stays under it", () => {
  const first = (g) => g.unique >= 40 && g.labelLength >= 40 && g.txtShare > 0.5;
  const real = ["tunnel-txt", "tunnel-null", "tunnel-cname", "tunnel-short"].map((f) => load(f).find((g) => g.domain === "tunnel.example"));
  assert.deepEqual(real.map(first), [true, false, false, false]);
  assert.deepEqual(real.map((g) => g.carried), [6021, 5547, 4861, 3285]);
  const lab = load("dns-lab").filter((g) => g.carried >= 2000).map((g) => [g.domain, g.carried]).sort();
  assert.deepEqual(lab, [["avshield.example", 3840], ["sync-cdn.example", 7118]]);
  const normal = fs.readFileSync(path.join(__dirname, "../data/normal-dns.csv"), "utf8").trim().split("\n").slice(1).map((l) => l.split(","));
  assert.equal(Math.max(...normal.map((r) => Number(r[6]))), 1027);
  assert.equal(normal.reduce((s, r) => s + Number(r[2]), 0), 6885);
});
