// pcap.js: reads classic .pcap files and decodes Ethernet, IPv4, IPv6, UDP and DNS.
// No libraries. Every read is bounds checked, because packet data cannot be trusted.
(function (root) {
  const TYPES = { 1: "A", 2: "NS", 5: "CNAME", 6: "SOA", 12: "PTR", 15: "MX", 16: "TXT", 28: "AAAA", 33: "SRV", 65: "HTTPS" };
  const RCODES = { 0: "NOERROR", 1: "FORMERR", 2: "SERVFAIL", 3: "NXDOMAIN", 5: "REFUSED" };

  // DNS names are length-prefixed labels. A length byte starting with bits 11 is a pointer
  // to an earlier offset (RFC 1035, section 4.1.4), so a hostile packet can form a loop.
  function readName(view, start, message) {
    const labels = [];
    let at = start;
    let end = -1;
    let hops = 0;
    for (;;) {
      if (at >= view.byteLength) throw new Error("name runs past the packet");
      const length = view.getUint8(at);
      if (length === 0) { if (end < 0) end = at + 1; break; }
      if ((length & 0xc0) === 0xc0) {
        if (at + 1 >= view.byteLength) throw new Error("cut-off pointer");
        if (end < 0) end = at + 2;
        hops += 1;
        if (hops > 32) throw new Error("pointer loop");
        at = message + (((length & 0x3f) << 8) | view.getUint8(at + 1));
        continue;
      }
      if (length > 63 || at + 1 + length > view.byteLength) throw new Error("bad label");
      let label = "";
      for (let i = 0; i < length; i += 1) label += String.fromCharCode(view.getUint8(at + 1 + i));
      labels.push(label);
      at += 1 + length;
    }
    return { name: labels.join("."), end };
  }

  const ipv4 = (view, at) => [0, 1, 2, 3].map((i) => view.getUint8(at + i)).join(".");
  function ipv6(view, at) {
    const parts = Array.from({ length: 8 }, (_, i) => view.getUint16(at + i * 2).toString(16));
    return parts.join(":").replace(/\b0(?::0)+\b/, ":").replace(/:{3,}/, "::");
  }

  function readRecordData(view, type, at, length, message) {
    if (type === 1 && length === 4) return ipv4(view, at);
    if (type === 28 && length === 16) return ipv6(view, at);
    if (type === 2 || type === 5 || type === 12) return readName(view, at, message).name;
    if (type === 16) {
      let text = "";
      let i = at;
      while (i < at + length) {
        const size = view.getUint8(i);
        for (let k = 1; k <= size && i + k < at + length; k += 1) text += String.fromCharCode(view.getUint8(i + k));
        i += size + 1;
      }
      return text;
    }
    return `${length} bytes`;
  }

  function readDns(view, message) {
    if (message + 12 > view.byteLength) throw new Error("short DNS header");
    const flags = view.getUint16(message + 2);
    const dns = {
      id: view.getUint16(message), response: flags >>> 15 === 1, recursion: (flags >>> 8 & 1) === 1,
      rcode: RCODES[flags & 15] || String(flags & 15), questions: [], answers: [], offset: message
    };
    const questionCount = view.getUint16(message + 4);
    const answerCount = view.getUint16(message + 6);
    let at = message + 12;
    for (let i = 0; i < questionCount; i += 1) {
      const { name, end } = readName(view, at, message);
      if (end + 4 > view.byteLength) throw new Error("short question");
      dns.questions.push({ name, type: TYPES[view.getUint16(end)] || String(view.getUint16(end)), start: at, end: end + 4 });
      at = end + 4;
    }
    for (let i = 0; i < answerCount; i += 1) {
      const { name, end } = readName(view, at, message);
      if (end + 10 > view.byteLength) throw new Error("short record");
      const type = view.getUint16(end);
      const length = view.getUint16(end + 8);
      if (end + 10 + length > view.byteLength) throw new Error("record runs past the packet");
      dns.answers.push({ name, type: TYPES[type] || String(type), ttl: view.getUint32(end + 4), data: readRecordData(view, type, end + 10, length, message), start: at, end: end + 10 + length });
      at = end + 10 + length;
    }
    return dns;
  }

  // Returns null for traffic that is not UDP DNS.
  function readFrame(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (view.byteLength < 14) return null;
    let at = 14;
    let etherType = view.getUint16(12);
    while (etherType === 0x8100 && at + 4 <= view.byteLength) { etherType = view.getUint16(at + 2); at += 4; }
    let source; let target; let protocol;
    const ipStart = at;
    if (etherType === 0x0800) {
      if (at + 20 > view.byteLength) return null;
      const headerLength = (view.getUint8(at) & 15) * 4;
      protocol = view.getUint8(at + 9);
      source = ipv4(view, at + 12);
      target = ipv4(view, at + 16);
      at += headerLength;
    } else if (etherType === 0x86dd) {
      if (at + 40 > view.byteLength) return null;
      protocol = view.getUint8(at + 6);
      source = ipv6(view, at + 8);
      target = ipv6(view, at + 24);
      at += 40;
    } else return null;
    if (protocol !== 17 || at + 8 > view.byteLength) return null;
    const sourcePort = view.getUint16(at);
    const targetPort = view.getUint16(at + 2);
    if (sourcePort !== 53 && targetPort !== 53) return null;
    return { source, target, sourcePort, targetPort, ipStart, udpStart: at, dns: readDns(view, at + 8) };
  }

  function readPcap(buffer) {
    const view = new DataView(buffer);
    if (view.byteLength < 24) throw new Error("This file is too short to be a capture.");
    const magic = view.getUint32(0, false);
    const formats = { 0xa1b2c3d4: [false, 1e6], 0xd4c3b2a1: [true, 1e6], 0xa1b23c4d: [false, 1e9], 0x4d3cb2a1: [true, 1e9] };
    if (magic === 0x0a0d0d0a) throw new Error("This is a pcapng file. In Wireshark, use Save As and choose “Wireshark/tcpdump - pcap”.");
    if (!formats[magic]) throw new Error("This is not a pcap file.");
    const [little, fraction] = formats[magic];
    const link = view.getUint32(20, little) & 0xffff;
    if (link !== 1) throw new Error("Only Ethernet captures are supported.");
    const packets = [];
    let skipped = 0;
    let at = 24;
    let number = 0;
    while (at + 16 <= view.byteLength) {
      const time = view.getUint32(at, little) + view.getUint32(at + 4, little) / fraction;
      const size = view.getUint32(at + 8, little);
      if (at + 16 + size > view.byteLength) { skipped += 1; break; }
      number += 1;
      const bytes = new Uint8Array(buffer, at + 16, size);
      try {
        const frame = readFrame(bytes);
        if (frame) packets.push({ number, time, size, bytes, ...frame }); else skipped += 1;
      } catch (error) { skipped += 1; }
      at += 16 + size;
    }
    return { packets, total: number, skipped };
  }

  // Shannon entropy in bits per character: how evenly the characters are used.
  function entropy(text) {
    const counts = {};
    for (const ch of text) counts[ch] = (counts[ch] || 0) + 1;
    return Object.values(counts).reduce((sum, n) => sum - (n / text.length) * Math.log2(n / text.length), 0);
  }
  const mean = (list) => list.reduce((a, b) => a + b, 0) / (list.length || 1);
  function median(list) {
    if (!list.length) return 0;
    const s = [...list].sort((a, b) => a - b);
    const mid = s.length >> 1;
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  }
  const baseDomain = (name) => name.split(".").slice(-2).join(".");

  // One row per client and base domain.
  function profile(packets) {
    const groups = new Map();
    const get = (client, domain) => {
      const key = `${client}|${domain}`;
      if (!groups.has(key)) groups.set(key, { key, client, domain, queries: [], failed: 0, bytesOut: 0 });
      return groups.get(key);
    };
    packets.forEach((p) => {
      const question = p.dns.questions[0];
      if (!question) return;
      const domain = baseDomain(question.name);
      if (p.dns.response) { if (p.dns.rcode === "NXDOMAIN") get(p.target, domain).failed += 1; } else {
        const group = get(p.source, domain);
        group.queries.push({ time: p.time, name: question.name, type: question.type, number: p.number });
        group.bytesOut += p.size;
      }
    });
    return [...groups.values()].filter((g) => g.queries.length).map((g) => {
      const labels = g.queries.map((q) => q.name.split(".")[0]);
      const gaps = g.queries.slice(1).map((q, i) => q.time - g.queries[i].time);
      const gapMean = mean(gaps);
      const spread = Math.sqrt(mean(gaps.map((x) => (x - gapMean) ** 2)));
      return { ...g, count: labels.length, unique: new Set(g.queries.map((q) => q.name)).size,
        labelLength: mean(labels.map((l) => l.length)), entropy: mean(labels.map(entropy)),
        txtShare: g.queries.filter((q) => q.type === "TXT").length / labels.length,
        // Everything in front of the domain, once per different name. It is all a tunnel can use to send data.
        carried: [...new Set(g.queries.map((q) => q.name))].reduce((s, n) => s + n.length - g.domain.length, 0),
        failShare: g.failed / labels.length, gap: median(gaps), jitter: gapMean ? spread / gapMean : 0 };
    }).sort((a, b) => b.unique - a.unique || b.count - a.count);
  }

  function base32Bytes(text) {
    const alphabet = "abcdefghijklmnopqrstuvwxyz234567";
    const out = [];
    let bits = 0;
    let value = 0;
    for (const ch of text.toLowerCase()) {
      const digit = alphabet.indexOf(ch);
      if (digit < 0) return null;
      value = (value << 5) | digit;
      bits += 5;
      if (bits >= 8) { bits -= 8; out.push((value >>> bits) & 255); value &= (1 << bits) - 1; }
    }
    return out;
  }

  // Labels are a 4 digit hex sequence number followed by base32 data.
  function rebuild(names) {
    const parts = new Map();
    names.forEach((name) => {
      const label = name.split(".")[0];
      if (/^[0-9a-f]{4}[a-z2-7]+$/i.test(label)) parts.set(parseInt(label.slice(0, 4), 16), label.slice(4));
    });
    const order = [...parts.keys()].sort((a, b) => a - b);
    const missing = order.length ? order[order.length - 1] + 1 - order.length : 0;
    const bytes = order.flatMap((k) => base32Bytes(parts.get(k)) || []);
    const printable = bytes.filter((b) => b === 9 || b === 10 || b === 13 || (b >= 32 && b < 127)).length;
    return { chunks: order.length, missing, bytes: bytes.length, printable: bytes.length ? printable / bytes.length : 0,
      text: bytes.map((b) => String.fromCharCode(b)).join("") };
  }

  const api = { readPcap, readFrame, readName, profile, entropy, base32Bytes, rebuild, baseDomain };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Pcap = api;
})(typeof self !== "undefined" ? self : this);
