// DNS Packet Lab: the page around js/pcap.js. Files are read in the browser and never uploaded.
const limits = { way: "shape", label: 40, unique: 40, txt: true, carried: 2000, skip: true };
const TRUSTED = "avshield.example"; // the antivirus service, which looks things up in the same way
let packets = [];
let groups = [];
let chosen = null;
let chosenPacket = null;

const clockOf = (time) => new Date(time * 1000).toISOString().slice(11, 19);
function reasons(g) {
  if (limits.way === "volume") {
    return [[g.carried >= limits.carried, `${g.carried.toLocaleString("en-US")} characters sent`], [!limits.skip || g.domain !== TRUSTED, g.domain === TRUSTED ? "the known antivirus service" : "not a known service"]];
  }
  return [
    [g.unique >= limits.unique, `${g.unique} different names`],
    [g.labelLength >= limits.label, `${g.labelLength.toFixed(0)} character labels`],
    [!limits.txt || g.txtShare > 0.5, `${Math.round(g.txtShare * 100)}% TXT`]
  ];
}
const flagged = (g) => reasons(g).every(([hit]) => hit);

function verdict(g) {
  if (flagged(g)) return ["Tunnel pattern", true];
  if (g.failShare > 0.5) return ["Mostly failed lookups", false];
  if (g.unique >= limits.unique) return ["Many names, but under the limits", false];
  if (g.count >= 20 && g.jitter < 0.05) return ["Regular check-in", false];
  return ["Ordinary", false];
}

function drawGroups() {
  const list = [...groups].sort((a, b) => flagged(b) - flagged(a) || b.unique - a.unique || b.count - a.count);
  const interesting = list.filter((g, i) => i < 4 || verdict(g)[0] !== "Ordinary").slice(0, 9);
  const shown = byId("show-all").checked ? list : interesting;
  byId("group-rows").replaceChildren(...shown.map((g) => {
    const tr = make("tr", null, g === chosen ? "is-selected" : "");
    const th = make("th"); th.scope = "row";
    const button = make("button", g.domain); button.type = "button";
    button.setAttribute("aria-pressed", String(g === chosen));
    button.addEventListener("click", () => { choose(g); byId("group-rows").querySelector("[aria-pressed=true]").focus(); });
    th.append(button, make("small", g.client));
    const [text, hot] = verdict(g);
    const last = make("td"); last.append(make("span", text, hot ? "flag" : "quiet"));
    tr.append(th, make("td", g.count), make("td", g.unique), make("td", g.labelLength.toFixed(1)), make("td", g.carried.toLocaleString("en-US")), make("td", g.entropy.toFixed(2)),
      make("td", `${Math.round(g.txtShare * 100)}%`), make("td", `${Math.round(g.failShare * 100)}%`), make("td", g.count > 1 ? `${g.gap.toFixed(1)} s` : "–"), last);
    return tr;
  }));
  byId("stat-flagged").textContent = groups.filter(flagged).length;
}

function drawScatter() {
  const box = byId("scatter");
  const width = Math.max(300, box.clientWidth);
  const height = 330;
  const m = { top: 16, right: 20, bottom: 44, left: 46 };
  const maxX = Math.max(60, ...groups.map((g) => g.labelLength + 4));
  const x = (v) => m.left + (v / maxX) * (width - m.left - m.right);
  const y = (v) => height - m.bottom - (v / 5) * (height - m.top - m.bottom);
  const chart = svgNode("svg", { viewBox: `0 0 ${width} ${height}`, width, height, role: "img", "aria-label": "Average label length against entropy for each client and domain. The table lists the values." });
  for (let v = 0; v <= 5; v += 1) {
    chart.append(svgNode("line", { x1: m.left, x2: width - m.right, y1: y(v), y2: y(v), class: "grid" }));
    chart.append(svgNode("text", { x: m.left - 8, y: y(v) + 4, "text-anchor": "end", class: "chart-axis" }, v));
  }
  for (let v = 0; v <= maxX; v += 10) chart.append(svgNode("text", { x: x(v), y: height - 24, "text-anchor": "middle", class: "chart-axis" }, v));
  chart.append(svgNode("text", { x: (m.left + width - m.right) / 2, y: height - 5, "text-anchor": "middle", class: "chart-axis" }, "Average label length, characters"));
  chart.append(svgNode("text", { x: 12, y: m.top + 110, class: "chart-axis", transform: `rotate(-90 12 ${m.top + 110})`, "text-anchor": "middle" }, "Entropy, bits"));
  chart.append(svgNode("line", { x1: x(limits.label), x2: x(limits.label), y1: m.top, y2: height - m.bottom, class: "average-line" }));
  [...groups].reverse().forEach((g) => {
    const r = 4 + Math.sqrt(g.unique) * 0.7;
    const dot = svgNode("circle", { cx: x(g.labelLength), cy: y(g.entropy), r, class: `rate-dot${flagged(g) ? " top" : ""}${g === chosen ? " is-chosen" : ""}` });
    addTip(dot, [g.domain, g.client, `${g.unique} names, ${g.labelLength.toFixed(1)} characters`, `Entropy ${g.entropy.toFixed(2)}`]);
    dot.addEventListener("click", () => choose(g));
    chart.append(dot);
    if (g.unique >= 40) {
      const right = x(g.labelLength) > x(limits.label);
      chart.append(svgNode("text", { x: right ? x(g.labelLength) : x(g.labelLength) - r - 6, y: right ? y(g.entropy) + r + 16 : y(g.entropy) + 4, "text-anchor": right ? "middle" : "end", class: "chart-label" }, g.domain));
    }
  });
  box.replaceChildren(chart);
}

const PARTS = [["eth", "Ethernet"], ["ip", "IP"], ["udp", "UDP"], ["dns", "DNS header"], ["question", "Question"], ["answer", "Answer"]];
function partAt(p, i) {
  if (i < p.ipStart) return "eth";
  if (i < p.udpStart) return "ip";
  if (i < p.udpStart + 8) return "udp";
  if (i < p.dns.offset + 12) return "dns";
  if (p.dns.questions.some((q) => i >= q.start && i < q.end)) return "question";
  return "answer";
}

function drawPacket() {
  const p = chosenPacket;
  const dump = byId("hex");
  dump.replaceChildren();
  for (let row = 0; row < p.bytes.length; row += 16) {
    const line = make("div", null, "hex-line");
    line.append(make("span", row.toString(16).padStart(4, "0"), "hex-offset"));
    const bytes = make("span", null, "hex-bytes");
    const chars = make("span", null, "hex-chars");
    for (let i = row; i < row + 16; i += 1) {
      if (i >= p.bytes.length) { bytes.append(make("span", "  ")); continue; }
      const kind = partAt(p, i);
      bytes.append(make("span", p.bytes[i].toString(16).padStart(2, "0"), `part-${kind}`));
      const c = p.bytes[i];
      chars.append(make("span", c >= 32 && c < 127 ? String.fromCharCode(c) : ".", `part-${kind}`));
    }
    line.append(bytes, chars);
    dump.append(line);
  }
  const q = p.dns.questions[0];
  const facts = [["Packet", `${p.number}, ${p.size} bytes`], ["Time", clockOf(p.time)], ["From", `${p.source} port ${p.sourcePort}`], ["To", `${p.target} port ${p.targetPort}`],
    ["Kind", p.dns.response ? `Response, ${p.dns.rcode}` : "Query"], ["ID", `0x${p.dns.id.toString(16).padStart(4, "0")}`], ["Name", q ? q.name : "none"], ["Type", q ? q.type : "none"]];
  p.dns.answers.forEach((a) => facts.push(["Answer", `${a.type} ${a.data} (TTL ${a.ttl})`]));
  byId("packet-facts").replaceChildren(...facts.map(([k, v]) => { const d = make("div"); d.append(make("dt", k), make("dd", v)); return d; }));
}

function drawChosen() {
  const g = chosen;
  byId("chosen-title").textContent = `${g.client} asking about ${g.domain}`;
  byId("chosen-why").textContent = reasons(g).map(([hit, text]) => `${hit ? "Meets" : "Misses"}: ${text}`).join(". ") + ".";
  const mine = packets.filter((p) => p.dns.questions[0] && Pcap.baseDomain(p.dns.questions[0].name) === g.domain && (p.source === g.client || p.target === g.client));
  const select = byId("packet-pick");
  select.replaceChildren(...mine.slice(0, 400).map((p) => {
    const o = make("option", `${p.number}  ${clockOf(p.time)}  ${p.dns.response ? "reply" : "query"}  ${p.dns.questions[0].type}  ${p.dns.questions[0].name.slice(0, 44)}`);
    o.value = p.number;
    return o;
  }));
  chosenPacket = mine[0];
  select.onchange = () => { chosenPacket = mine.find((p) => p.number === Number(select.value)); drawPacket(); };
  drawPacket();
  const out = Pcap.rebuild(g.queries.map((q) => q.name));
  const works = out.chunks >= 5 && out.printable > 0.95;
  byId("rebuilt").textContent = works ? out.text : "";
  byId("rebuilt").hidden = !works;
  byId("rebuild-note").textContent = works
    ? `${out.chunks} pieces, ${out.missing} missing, ${out.bytes.toLocaleString("en-US")} bytes. Sorted by sequence number and decoded from base32:`
    : "The first labels in these names do not decode to readable text.";
  byId("filters").textContent = [`ip.addr == ${g.client} && dns.qry.name contains "${g.domain}"`,
    ...(g.txtShare > 0.5 ? ["dns.qry.type == 16 && dns.qry.name.len > 50"] : []),
    ...(g.failShare > 0.5 ? [`dns.flags.rcode == 3 && ip.dst == ${g.client}`] : [])].join("\n");
}

function choose(g) { chosen = g; drawGroups(); drawScatter(); drawChosen(); }
function redraw() { hideChartTip(); drawGroups(); drawScatter(); if (chosen) byId("chosen-why").textContent = reasons(chosen).map(([hit, text]) => `${hit ? "Meets" : "Misses"}: ${text}`).join(". ") + "."; }

function open(buffer, name) {
  const status = byId("load-status");
  try {
    const started = performance.now();
    const capture = Pcap.readPcap(buffer);
    if (!capture.packets.length) throw new Error("No DNS packets were found in this capture.");
    packets = capture.packets;
    groups = Pcap.profile(packets);
    const ms = performance.now() - started;
    byId("stat-packets").textContent = capture.total.toLocaleString("en-US");
    byId("stat-dns").textContent = packets.length.toLocaleString("en-US");
    byId("stat-pairs").textContent = groups.length;
    status.textContent = `${name}: ${(buffer.byteLength / 1024).toFixed(0)} KB decoded in ${ms.toFixed(0)} ms.${capture.skipped ? ` ${capture.skipped} packets were not readable DNS.` : ""}`;
    choose([...groups].sort((a, b) => flagged(b) - flagged(a))[0]);
  } catch (error) { status.textContent = error.message; }
}
async function loadLab() {
  const name = byId("capture-pick").value;
  byId("load-status").textContent = "Loading the capture…";
  try {
    const response = await fetch(`data/${name}.pcap`);
    if (!response.ok) throw new Error();
    open(await response.arrayBuffer(), `${name}.pcap`);
  } catch (error) { byId("load-status").textContent = "The capture could not be loaded. Download it below and open it with “Open a capture”."; }
}

byId("file").addEventListener("change", async (e) => { const f = e.target.files[0]; if (f) open(await f.arrayBuffer(), f.name); });
byId("capture-pick").addEventListener("change", loadLab);
function pickWay(way) {
  limits.way = way;
  document.querySelectorAll("[data-way]").forEach((el) => { el.hidden = el.dataset.way !== way; });
  document.querySelectorAll("[data-pick-way]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.pickWay === way)));
  if (groups.length) redraw();
}
document.querySelectorAll("[data-pick-way]").forEach((b) => b.addEventListener("click", () => pickWay(b.dataset.pickWay)));
byId("carried-limit").addEventListener("input", (e) => { limits.carried = Number(e.target.value); byId("carried-value").textContent = limits.carried.toLocaleString("en-US"); redraw(); });
byId("skip-known").addEventListener("change", (e) => { limits.skip = e.target.checked; redraw(); });
byId("label-limit").addEventListener("input", (e) => { limits.label = Number(e.target.value); byId("label-value").textContent = limits.label; redraw(); });
byId("unique-limit").addEventListener("input", (e) => { limits.unique = Number(e.target.value); byId("unique-value").textContent = limits.unique; redraw(); });
byId("txt-limit").addEventListener("change", (e) => { limits.txt = e.target.checked; redraw(); });
byId("show-all").addEventListener("change", drawGroups);
onWidthChange(() => groups.length && redraw());
pickWay("shape");
loadLab();
