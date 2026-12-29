// Contact Pattern Analysis
// Reads the fictional call log, cleans it, then looks for one pattern: two different
// PIN holders calling the same outside number within a few minutes of each other.

const NUMBER_NOTES = {
  "555-0117": "Attorney office",
  "555-0125": "Bail bond company",
  "555-0142": "No registered owner",
  "555-0163": "Family, listed by two cousins",
  "555-0188": "Voicemail box"
};
const ATTORNEY = "555-0117";
const RUNS = 2000;

const settings = { dedupe: true, setAsideAttorney: true, minutes: 10, number: "555-0142" };

function parseRows(text) {
  const lines = text.trim().split("\n");
  const names = lines[0].split(",");
  return lines.slice(1).map((line) => {
    const cells = line.split(",");
    const row = {};
    names.forEach((name, i) => { row[name] = cells[i]; });
    row.minutes = Number(row.minutes);
    const [date, time] = row.start.split(" ");
    const [h, m, s] = time.split(":").map(Number);
    row.date = date;
    row.clock = h * 60 + m + s / 60;
    row.day = Math.round((Date.parse(date + "T00:00:00Z") - Date.parse("2026-09-07T00:00:00Z")) / 86400000);
    return row;
  });
}

const allRows = parseRows(CONTACT_CSV);

function cleanRows() {
  const seen = new Set();
  return allRows.filter((row) => {
    if (settings.setAsideAttorney && row.number === ATTORNEY) return false;
    if (settings.dedupe) {
      if (seen.has(row.call_id)) return false;
      seen.add(row.call_id);
    }
    return true;
  });
}

// A close pair: back-to-back calls to one number, from two different PIN holders,
// where the second starts within the chosen minutes after the first one ends.
function closePairs(calls, minutes) {
  const ordered = calls
    .map((call) => ({ call, at: call.day * 1440 + call.clock }))
    .sort((a, b) => a.at - b.at);
  const pairs = [];
  for (let i = 1; i < ordered.length; i += 1) {
    const first = ordered[i - 1];
    const second = ordered[i];
    const gap = second.at - (first.at + first.call.minutes);
    if (first.call.booking !== second.call.booking && gap <= minutes) {
      pairs.push({ first: first.call, second: second.call, gap });
    }
  }
  return pairs;
}

// Permutation test. Under the null hypothesis, the dates people call are unrelated to each other.
// So keep each caller and time of day, shuffle only the dates, and count again.
function chanceCheck(calls, minutes, seen) {
  const random = Stats.seeded(35);
  const days = calls.map((call) => call.day);
  const counts = [];
  for (let run = 0; run < RUNS; run += 1) {
    for (let i = days.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [days[i], days[j]] = [days[j], days[i]];
    }
    const shuffled = calls.map((call, i) => ({ ...call, day: days[i] }));
    counts.push(closePairs(shuffled, minutes).length);
  }
  const sorted = [...counts].sort((a, b) => a - b);
  return {
    counts,
    average: counts.reduce((sum, n) => sum + n, 0) / RUNS,
    // Adding one to both counts keeps an estimated p-value from ever being zero.
    p: (1 + counts.filter((n) => n >= seen).length) / (RUNS + 1),
    high: sorted[Math.floor(RUNS * 0.95) - 1]
  };
}

function summarize() {
  const rows = cleanRows();
  const groups = new Map();
  rows.forEach((row) => {
    if (!groups.has(row.number)) groups.set(row.number, []);
    groups.get(row.number).push(row);
  });
  const numbers = [...groups].map(([number, calls]) => {
    const callers = new Set(calls.map((c) => c.booking));
    const units = [...new Set(calls.map((c) => c.unit))].sort();
    const shared = callers.size > 1;
    const pairs = shared ? closePairs(calls, settings.minutes) : [];
    const check = shared ? chanceCheck(calls, settings.minutes, pairs.length) : null;
    return { number, calls, callers: callers.size, units, shared, pairs, check, stands: false };
  });
  const tested = numbers.filter((item) => item.shared);
  Stats.holm(tested.map((item) => item.check.p)).forEach((p, i) => {
    tested[i].check.adjusted = p;
    tested[i].stands = p < 0.05;
  });
  numbers.sort((a, b) => b.calls.length - a.calls.length || a.number.localeCompare(b.number));
  return { rows, numbers };
}

// ---------- drawing helpers ----------
const SVG = "http://www.w3.org/2000/svg";
function el(name, attrs = {}, text) {
  const node = document.createElementNS(SVG, name);
  Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
  if (text !== undefined) node.textContent = text;
  return node;
}
function html(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function clockLabel(minutes) {
  const h = Math.floor(minutes / 60);
  const m = Math.floor(minutes % 60);
  return `${h}:${String(m).padStart(2, "0")}`;
}
function dateLabel(iso) {
  return new Date(iso + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}
function marker(unit, x, y, r) {
  const cls = `mark unit-${unit}`;
  if (unit === "A") return el("circle", { cx: x, cy: y, r, class: cls });
  if (unit === "B") return el("rect", { x: x - r * 0.9, y: y - r * 0.9, width: r * 1.8, height: r * 1.8, class: cls });
  return el("path", { d: `M${x} ${y - r * 1.15}L${x + r * 1.1} ${y + r * 0.85}L${x - r * 1.1} ${y + r * 0.85}Z`, class: cls });
}

const $ = (id) => document.getElementById(id);
const tip = $("chart-tip");
function showTip(event, lines) {
  tip.replaceChildren(...lines.map((line, i) => html(i ? "span" : "strong", line)));
  tip.hidden = false;
  const box = tip.getBoundingClientRect();
  const x = Math.min(event.clientX + 14, window.innerWidth - box.width - 8);
  const y = event.clientY - box.height - 12;
  tip.style.left = `${Math.max(8, x)}px`;
  tip.style.top = `${y < 8 ? event.clientY + 16 : y}px`;
}
function hideTip() { tip.hidden = true; }
function hover(node, lines) {
  node.addEventListener("pointerenter", (e) => showTip(e, lines));
  node.addEventListener("pointermove", (e) => showTip(e, lines));
  node.addEventListener("pointerleave", hideTip);
}

const showP = (p) => (p < 0.01 ? p.toFixed(4) : p.toFixed(2));

function drawTable(summary) {
  const body = $("number-rows");
  body.replaceChildren();
  summary.numbers.forEach((item) => {
    const tr = document.createElement("tr");
    if (item.number === settings.number) tr.className = "is-selected";
    const nameCell = document.createElement("th");
    nameCell.scope = "row";
    const button = html("button", item.number);
    button.type = "button";
    button.dataset.number = item.number;
    button.setAttribute("aria-pressed", String(item.number === settings.number));
    button.addEventListener("click", () => selectNumber(item.number));
    nameCell.append(button, html("small", NUMBER_NOTES[item.number] || "Family or friend"));
    tr.append(nameCell, html("td", item.calls.length), html("td", item.callers), html("td", item.units.join(", ")));
    tr.append(html("td", item.shared ? item.pairs.length : "–"));
    tr.append(html("td", item.shared ? item.check.average.toFixed(1) : "–"));
    tr.append(html("td", item.shared ? showP(item.check.adjusted) : "–"));
    const result = html("td");
    if (item.stands) result.append(html("span", "Stands out", "flag"));
    else result.append(html("span", item.shared ? "Within chance" : "One caller", "quiet"));
    tr.append(result);
    body.append(tr);
  });
}

function drawLinks(summary) {
  const box = $("link-chart");
  const width = Math.max(300, box.clientWidth);
  const callers = [...new Map(allRows.map((r) => [r.booking, r])).values()]
    .sort((a, b) => a.unit.localeCompare(b.unit) || a.booking.localeCompare(b.booking));
  const numbers = [...summary.numbers].sort((a, b) => b.callers - a.callers || b.calls.length - a.calls.length);
  const height = width > 380 && window.innerWidth > 900 ? 860 : 470;
  const left = 118;
  const right = width - 78;
  const callerY = (i) => 30 + i * ((height - 60) / (callers.length - 1));
  const numberY = (i) => 18 + i * ((height - 36) / Math.max(1, numbers.length - 1));
  const svg = el("svg", { viewBox: `0 0 ${width} ${height}`, width, height, role: "img",
    "aria-label": `Links between eight PIN holders and ${numbers.length} outside numbers. ${settings.number} is highlighted. The table lists the same counts.` });
  const edges = el("g");
  const nodes = el("g");
  numbers.forEach((item, n) => {
    const chosen = item.number === settings.number;
    callers.forEach((caller, c) => {
      const count = item.calls.filter((r) => r.booking === caller.booking).length;
      if (!count) return;
      const x1 = left + 8, y1 = callerY(c), x2 = right - 8, y2 = numberY(n), mid = (x1 + x2) / 2;
      const path = el("path", { d: `M${x1} ${y1}C${mid} ${y1} ${mid} ${y2} ${x2} ${y2}`,
        class: chosen ? `edge chosen unit-${caller.unit}` : "edge", "stroke-width": (0.8 + Math.sqrt(count) * 0.75).toFixed(2) });
      hover(path, [`${caller.pin_holder} → ${item.number}`, `${count} ${count === 1 ? "call" : "calls"}`]);
      if (chosen) nodes.append(path); else edges.append(path);
    });
  });
  callers.forEach((caller, c) => {
    nodes.append(marker(caller.unit, left, callerY(c), 6));
    nodes.append(el("text", { x: left - 14, y: callerY(c) + 4, "text-anchor": "end", class: "chart-label" }, caller.pin_holder));
  });
  numbers.forEach((item, n) => {
    const chosen = item.number === settings.number;
    const group = el("g", { class: chosen ? "number-node chosen" : "number-node" });
    group.append(el("rect", { x: right - 10, y: numberY(n) - 12, width: 88, height: 24, class: "hit" }));
    group.append(el("circle", { cx: right, cy: numberY(n), r: 5 }));
    group.append(el("text", { x: right + 11, y: numberY(n) + 4, class: "chart-label" }, item.number));
    group.addEventListener("click", () => selectNumber(item.number));
    hover(group, [item.number, NUMBER_NOTES[item.number] || "Family or friend", `${item.calls.length} calls, ${item.callers} ${item.callers === 1 ? "caller" : "callers"}`]);
    nodes.append(group);
  });
  svg.append(edges, nodes);
  box.replaceChildren(svg);
}

function drawTimeline(item) {
  const box = $("time-chart");
  const width = Math.max(300, box.clientWidth);
  const height = 330;
  const m = { top: 14, right: 14, bottom: 32, left: 46 };
  const x = (day) => m.left + ((day + 0.5) / 28) * (width - m.left - m.right);
  const y = (clock) => m.top + ((clock - 540) / 720) * (height - m.top - m.bottom);
  const svg = el("svg", { viewBox: `0 0 ${width} ${height}`, width, height, role: "img",
    "aria-label": `Calls to ${item.number} by date and time of day. ${item.pairs.length} close pairs are joined by a line and listed below.` });
  for (let h = 9; h <= 21; h += 3) {
    svg.append(el("line", { x1: m.left, x2: width - m.right, y1: y(h * 60), y2: y(h * 60), class: "grid" }));
    svg.append(el("text", { x: m.left - 8, y: y(h * 60) + 4, "text-anchor": "end", class: "chart-axis" }, `${h}:00`));
  }
  for (let d = 0; d < 28; d += 7) {
    const iso = new Date(Date.parse("2026-09-07T00:00:00Z") + d * 86400000).toISOString().slice(0, 10);
    svg.append(el("text", { x: x(d), y: height - 9, "text-anchor": d ? "middle" : "start", class: "chart-axis" }, dateLabel(iso)));
  }
  // The two calls in a pair sit side by side: first caller on the left, second on the right.
  const step = Math.min(7, (width - m.left - m.right) / 28 / 2.4);
  const shift = new Map();
  item.pairs.forEach((pair) => {
    if (pair.first.day !== pair.second.day) return;
    if (!shift.has(pair.first)) shift.set(pair.first, -step);
    shift.set(pair.second, step);
    const middle = (y(pair.first.clock) + y(pair.second.clock)) / 2;
    svg.append(el("rect", { x: x(pair.first.day) - step - 8, y: middle - 11, width: step * 2 + 16, height: 22, rx: 11, class: "pair-mark" }));
  });
  item.calls.forEach((call) => {
    const cx = x(call.day) + (shift.get(call) || 0);
    svg.append(marker(call.unit, cx, y(call.clock), 4.6));
    const hit = el("circle", { cx, cy: y(call.clock), r: 9, class: "hit" });
    hover(hit, [`${call.pin_holder}, Unit ${call.unit}`, `${dateLabel(call.date)}, ${clockLabel(call.clock)}, ${call.minutes} min`, call.call_id]);
    svg.append(hit);
  });
  box.replaceChildren(svg);
}

function drawChance(item) {
  const box = $("chance-chart");
  const text = $("chance-text");
  if (!item.shared) {
    box.replaceChildren();
    text.textContent = "Only one PIN holder called this number, so there is nothing to compare.";
    return;
  }
  const seen = item.pairs.length;
  const max = Math.max(seen, ...item.check.counts) + 1;
  const bins = Array.from({ length: max + 1 }, (_, k) => item.check.counts.filter((n) => n === k).length);
  const width = Math.max(280, box.clientWidth);
  const height = 220;
  const m = { top: 34, right: 12, bottom: 40, left: 12 };
  const slot = (width - m.left - m.right) / (max + 1);
  const tall = Math.max(...bins);
  const base = height - m.bottom;
  const svg = el("svg", { viewBox: `0 0 ${width} ${height}`, width, height, role: "img",
    "aria-label": `Close pairs in ${RUNS} shuffles: average ${item.check.average.toFixed(1)}, 95 percent had ${item.check.high} or fewer. The log has ${seen}.` });
  svg.append(el("line", { x1: m.left, x2: width - m.right, y1: base, y2: base, class: "grid" }));
  const every = slot < 20 ? 5 : 1;
  bins.forEach((count, k) => {
    const cx = m.left + slot * (k + 0.5);
    const h = count ? Math.max(1.5, (count / tall) * (base - m.top)) : 0;
    const w = Math.min(24, slot - 2);
    if (count) {
      const bar = el("path", { d: `M${cx - w / 2} ${base}v${-h}h${w}v${h}Z`, class: "chance-bar" });
      hover(bar, [`${k} close ${k === 1 ? "pair" : "pairs"}`, `${count} of ${RUNS} shuffles`]);
      svg.append(bar);
    }
    if (k % every === 0) svg.append(el("text", { x: cx, y: base + 16, "text-anchor": "middle", class: "chart-axis" }, k));
  });
  const sx = m.left + slot * (seen + 0.5);
  svg.append(el("line", { x1: sx, x2: sx, y1: m.top - 10, y2: base, class: "seen-line" }));
  const anchor = sx > width - 80 ? "end" : sx < 80 ? "start" : "middle";
  svg.append(el("text", { x: sx, y: 16, "text-anchor": anchor, class: "chart-label strong" }, `Call log: ${seen}`));
  svg.append(el("text", { x: width / 2, y: height - 6, "text-anchor": "middle", class: "chart-axis" }, "Close pairs per shuffle"));
  box.replaceChildren(svg);
  text.textContent = item.stands
    ? `The log has ${seen} close pairs. Shuffled dates averaged ${item.check.average.toFixed(1)}, and 95% of shuffles had ${item.check.high} or fewer. Adjusted p = ${showP(item.check.adjusted)}. Coincidence alone is a poor explanation.`
    : `The log has ${seen} close pairs. Shuffled dates averaged ${item.check.average.toFixed(1)}, and 95% of shuffles had ${item.check.high} or fewer. Adjusted p = ${showP(item.check.adjusted)}. This looks like ordinary traffic.`;
}

function drawPairs(item) {
  const body = $("pair-rows");
  body.replaceChildren();
  item.pairs.forEach((pair) => {
    const tr = document.createElement("tr");
    const gap = Math.max(0, pair.gap);
    [dateLabel(pair.first.date), `${pair.first.pin_holder} (${pair.first.unit})`, clockLabel(pair.first.clock),
      `${pair.second.pin_holder} (${pair.second.unit})`, clockLabel(pair.second.clock), `${gap.toFixed(0)} min`,
      `${pair.first.call_id}, ${pair.second.call_id}`].forEach((value) => tr.append(html("td", value)));
    body.append(tr);
  });
  $("pair-summary").textContent = item.pairs.length
    ? `Show the ${item.pairs.length} close ${item.pairs.length === 1 ? "pair" : "pairs"} for ${item.number}`
    : `No close pairs for ${item.number}`;
}

// Who calls first, and who follows.
function drawOrder(item) {
  const people = [...new Map(item.calls.map((c) => [c.pin_holder, c.unit]))].sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]));
  const head = document.createElement("tr");
  head.append(html("th", "First caller"), ...people.map(([name]) => { const th = html("th", name.split(" ")[1]); th.scope = "col"; return th; }));
  $("order-head").replaceChildren(head);
  const count = (a, b) => item.pairs.filter((p) => p.first.pin_holder === a && p.second.pin_holder === b).length;
  const most = Math.max(1, ...people.flatMap(([a]) => people.map(([b]) => count(a, b))));
  $("order-rows").replaceChildren(...people.map(([a, unit]) => {
    const tr = document.createElement("tr");
    const th = html("th", `${a} (${unit})`); th.scope = "row"; tr.append(th);
    people.forEach(([b]) => {
      const n = count(a, b);
      const td = html("td", a === b ? "" : n || "·");
      td.style.setProperty("--fill", `${Math.round((n / most) * 85)}%`);
      if (n / most > 0.55) td.className = "is-strong";
      tr.append(td);
    });
    return tr;
  }));
}

function drawCentrality(summary) {
  const neighbors = new Map();
  const join = (a, b) => { if (!neighbors.has(a)) neighbors.set(a, new Set()); neighbors.get(a).add(b); };
  summary.rows.forEach((r) => { join(r.pin_holder, r.number); join(r.number, r.pin_holder); });
  const scores = [...Stats.betweenness(new Map([...neighbors].map(([k, v]) => [k, [...v]])))].sort((a, b) => b[1] - a[1]).slice(0, 7);
  const most = scores[0][1] || 1;
  $("centrality").replaceChildren(...scores.map(([name, value]) => {
    const li = html("li", undefined, name === settings.number ? "is-best" : "");
    const track = html("span", undefined, "rank-track");
    const bar = html("span", undefined, "rank-bar");
    bar.style.width = `${(value / most) * 100}%`;
    track.append(bar);
    li.append(html("strong", NUMBER_NOTES[name] ? `${name}, ${NUMBER_NOTES[name].toLowerCase()}` : name), track, html("span", value.toFixed(3), "rank-score"));
    return li;
  }));
}

let current;
function update() {
  current = summarize();
  if (!current.numbers.some((n) => n.number === settings.number)) settings.number = "555-0142";
  paint();
}
function paint() {
  hideTip();
  const item = current.numbers.find((n) => n.number === settings.number);
  $("stat-loaded").textContent = allRows.length;
  $("stat-counted").textContent = current.rows.length;
  $("stat-selected").textContent = item.calls.length;
  $("stat-pairs").textContent = item.shared ? item.pairs.length : "–";
  document.querySelectorAll("[data-selected-number]").forEach((node) => { node.textContent = item.number; });
  $("minutes-value").textContent = `${settings.minutes} min`;
  drawTable(current);
  drawLinks(current);
  drawTimeline(item);
  drawChance(item);
  drawOrder(item);
  drawCentrality(current);
  drawPairs(item);
}
function selectNumber(number) {
  settings.number = number;
  const hadFocus = document.activeElement && document.activeElement.dataset.number;
  paint();
  if (hadFocus) document.querySelector(`button[data-number="${number}"]`).focus();
}

$("dedupe").addEventListener("change", (e) => { settings.dedupe = e.target.checked; update(); });
$("attorney").addEventListener("change", (e) => { settings.setAsideAttorney = e.target.checked; update(); });
$("minutes").addEventListener("input", (e) => { settings.minutes = Number(e.target.value); update(); });
$("reset").addEventListener("click", () => {
  Object.assign(settings, { dedupe: true, setAsideAttorney: true, minutes: 10, number: "555-0142" });
  $("dedupe").checked = true;
  $("attorney").checked = true;
  $("minutes").value = 10;
  update();
});
window.addEventListener("scroll", hideTip, { passive: true });

let lastWidth = window.innerWidth;
window.addEventListener("resize", () => {
  if (window.innerWidth === lastWidth) return;
  lastWidth = window.innerWidth;
  paint();
});

update();

// Results of analysis/calibrate_contacts.py: the same test on logs where the truth is known.
fetch("data/contact-calibration.json").then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((c) => {
  const rows = [["Four callers who have nothing to do with each other", c.unrelated, "a false alarm"], ["The same, but each keeps to two favorite weekdays", c.habits, "a false alarm"],
    ...Object.entries(c.relays).map(([n, share]) => [`${n} relayed calls hidden among the 29`, share, "the right answer"])];
  document.getElementById("calibration-rows").replaceChildren(...rows.map(([name, share, kind]) => {
    const tr = document.createElement("tr");
    const th = document.createElement("th"); th.scope = "row"; th.textContent = name;
    tr.append(th, ...[`${(share * 100).toFixed(share < 0.1 ? 1 : 0)}%`, kind].map((text) => { const td = document.createElement("td"); td.textContent = text; return td; }));
    return tr;
  }));
}).catch(() => {});
