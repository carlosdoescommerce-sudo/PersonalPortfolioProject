// Jail Incident Rates: the same reports counted three different ways.
const DAYS = 84;
const reports = readCsv(INCIDENT_CSV);
const unitNames = Object.keys(UNIT_POPULATION);
const view = { mode: "reports", type: "All" };

function firstPerEvent(rows) {
  const seen = new Set();
  return rows.filter((row) => !seen.has(row.event_id) && seen.add(row.event_id));
}
const events = firstPerEvent(reports);

// Each unit against the rest of the jail, corrected for making six comparisons.
function compareUnits(units) {
  const total = units.reduce((s, u) => s + u.count, 0);
  const exposure = units.reduce((s, u) => s + u.base, 0);
  const p = units.map((u) => Stats.poissonRateTest(u.count, u.base, total - u.count, exposure - u.base));
  const adjusted = Stats.holm(p);
  const shrunk = Stats.shrinkRates(units.map((u) => u.count), units.map((u) => u.base));
  return units.map((u, i) => ({ ...u, p: p[i], adjusted: adjusted[i], steady: shrunk.rates[i],
    ratio: total === u.count ? null : u.rate / ((total - u.count) / (exposure - u.base)) }));
}

function measure() {
  const source = view.mode === "reports" ? reports : events;
  const rows = source.filter((row) => view.type === "All" || row.type === view.type);
  const personDays = Object.values(UNIT_POPULATION).reduce((a, b) => a + b, 0) * DAYS;
  const average = (rows.length / personDays) * 1000;
  const units = unitNames.map((unit) => {
    const count = rows.filter((row) => row.unit === unit).length;
    const base = (UNIT_POPULATION[unit] * DAYS) / 1000;
    const [low, high] = Stats.countRange(count).map((n) => n / base);
    return { unit, count, base, rate: count / base, low, high };
  });
  return { rows, units: compareUnits(units), average };
}

function drawBars(data) {
  const rateMode = view.mode === "rate";
  const box = byId("unit-chart");
  const width = Math.max(300, box.clientWidth);
  const m = { top: 30, right: 44, bottom: 30, left: 58 };
  const slot = 46;
  const height = m.top + m.bottom + slot * unitNames.length;
  const top = Math.max(1, ...data.units.map((u) => (rateMode ? u.high : u.count))) * 1.05;
  const x = (value) => m.left + (value / top) * (width - m.left - m.right);
  const chart = svgNode("svg", { viewBox: `0 0 ${width} ${height}`, width, height, role: "img",
    "aria-label": rateMode ? "Events per 1,000 people per day by unit, with likely ranges. The table lists the values." : "Count by unit. The table lists the values." });
  const step = [1, 2, 5, 10, 20].find((s) => top / s <= 6) || 20;
  for (let v = 0; v <= top; v += step) {
    chart.append(svgNode("line", { x1: x(v), x2: x(v), y1: m.top, y2: height - m.bottom, class: "grid" }));
    chart.append(svgNode("text", { x: x(v), y: height - 10, "text-anchor": "middle", class: "chart-axis" }, v));
  }
  const most = [...data.units].sort((a, b) => (rateMode ? b.rate - a.rate : b.count - a.count))[0].unit;
  data.units.forEach((u, i) => {
    const cy = m.top + slot * (i + 0.5);
    const value = rateMode ? u.rate : u.count;
    chart.append(svgNode("text", { x: m.left - 12, y: cy + 4, "text-anchor": "end", class: "chart-label" }, `Unit ${u.unit}`));
    if (rateMode) {
      chart.append(svgNode("line", { x1: x(u.low), x2: x(u.high), y1: cy, y2: cy, class: u.unit === most ? "range-line top" : "range-line" }));
      chart.append(svgNode("circle", { cx: x(value), cy, r: 6.5, class: u.unit === most ? "rate-dot top" : "rate-dot" }));
      chart.append(svgNode("path", { d: `M${x(u.steady)} ${cy - 8}l5 8l-5 8l-5 -8Z`, class: "steady-mark" }));
    } else {
      const w = Math.max(1, x(value) - m.left);
      chart.append(svgNode("path", { d: `M${m.left} ${cy - 11}h${Math.max(0, w - 4)}q4 0 4 4v14q0 4 -4 4h${-Math.max(0, w - 4)}Z`, class: u.unit === most ? "count-bar top" : "count-bar" }));
      chart.append(svgNode("text", { x: m.left + w + 8, y: cy + 4, class: "chart-label" }, value));
    }
    const hit = svgNode("rect", { x: 0, y: cy - slot / 2, width, height: slot, class: "hit" });
    addTip(hit, [`Unit ${u.unit}, ${UNIT_POPULATION[u.unit]} people`, `${u.count} ${view.mode === "reports" ? "reports" : "events"}`,
      `${u.rate.toFixed(1)} per 1,000 people per day`, `Likely range ${u.low.toFixed(1)} to ${u.high.toFixed(1)}`, `Steadied rate ${u.steady.toFixed(1)}`]);
    chart.append(hit);
  });
  if (rateMode) {
    const ax = x(data.average);
    chart.append(svgNode("line", { x1: ax, x2: ax, y1: m.top - 6, y2: height - m.bottom, class: "average-line" }));
    chart.append(svgNode("text", { x: ax, y: 16, "text-anchor": "middle", class: "chart-label" }, `Jail average ${data.average.toFixed(1)}`));
  }
  box.replaceChildren(chart);
}

function drawTimes(data) {
  const blocks = [[0, 5], [5, 8], [8, 11], [11, 14], [14, 17], [17, 20], [20, 24]];
  const rows = view.mode === "reports" ? data.rows : firstPerEvent(data.rows);
  const counts = unitNames.map((unit) => blocks.map(([a, b]) => rows.filter((row) => {
    const hour = Number(row.time.slice(11, 13));
    return row.unit === unit && hour >= a && hour < b;
  }).length));
  const most = Math.max(1, ...counts.flat());
  const head = document.createElement("tr");
  head.append(make("th", "Unit"), ...blocks.map(([a, b]) => { const th = make("th", `${a} to ${b}`); th.scope = "col"; return th; }));
  byId("time-head").replaceChildren(head);
  byId("time-rows").replaceChildren(...unitNames.map((unit, i) => {
    const tr = document.createElement("tr");
    const th = make("th", unit); th.scope = "row"; tr.append(th);
    counts[i].forEach((n) => {
      const td = make("td", n || "·");
      td.style.setProperty("--fill", `${Math.round((n / most) * 85)}%`);
      if (n / most > 0.55) td.className = "is-strong";
      tr.append(td);
    });
    return tr;
  }));
}

// Weekly events for the whole jail, with the limits ordinary luck would stay inside.
function drawWeeks() {
  const start = Date.parse("2026-07-06T00:00:00Z");
  const weeks = Array(12).fill(0);
  events.forEach((e) => { weeks[Math.floor((Date.parse(`${e.time.slice(0, 10)}T00:00:00Z`) - start) / 604800000)] += 1; });
  const mean = weeks.reduce((a, b) => a + b, 0) / 12;
  const upper = mean + 3 * Math.sqrt(mean);
  const box = byId("week-chart");
  const width = Math.max(300, box.clientWidth);
  const height = 220;
  const m = { top: 24, right: 12, bottom: 30, left: 34 };
  const x = (i) => m.left + ((i + 0.5) / 12) * (width - m.left - m.right);
  const y = (v) => height - m.bottom - (v / 18) * (height - m.top - m.bottom);
  const chart = svgNode("svg", { viewBox: `0 0 ${width} ${height}`, width, height, role: "img", "aria-label": `Events each week: ${weeks.join(", ")}. The upper limit is ${upper.toFixed(1)}.` });
  [0, 6, 12, 18].forEach((v) => {
    chart.append(svgNode("line", { x1: m.left, x2: width - m.right, y1: y(v), y2: y(v), class: "grid" }));
    chart.append(svgNode("text", { x: m.left - 8, y: y(v) + 4, "text-anchor": "end", class: "chart-axis" }, v));
  });
  chart.append(svgNode("line", { x1: m.left, x2: width - m.right, y1: y(upper), y2: y(upper), class: "average-line" }));
  chart.append(svgNode("text", { x: width - m.right, y: y(upper) - 7, "text-anchor": "end", class: "chart-label" }, `Upper limit ${upper.toFixed(1)}`));
  chart.append(svgNode("line", { x1: m.left, x2: width - m.right, y1: y(mean), y2: y(mean), class: "mean-line" }));
  chart.append(svgNode("path", { d: weeks.map((n, i) => `${i ? "L" : "M"}${x(i)} ${y(n)}`).join(""), class: "week-line" }));
  weeks.forEach((n, i) => {
    const dot = svgNode("circle", { cx: x(i), cy: y(n), r: 5.5, class: n > upper ? "rate-dot top" : "rate-dot" });
    addTip(dot, [`Week ${i + 1}`, `${n} events`, `Average ${mean.toFixed(1)}`]);
    chart.append(dot);
    chart.append(svgNode("text", { x: x(i), y: height - 10, "text-anchor": "middle", class: "chart-axis" }, i + 1));
  });
  box.replaceChildren(chart);
}

// Could this much data have found a real problem in each unit?
function drawPower() {
  const base = unitNames.map((u) => (UNIT_POPULATION[u] * DAYS) / 1000);
  const total = base.reduce((a, b) => a + b, 0);
  const rate = events.length / total;
  byId("power-rows").replaceChildren(...unitNames.map((unit, i) => {
    const tr = make("tr");
    const th = make("th", `Unit ${unit}`); th.scope = "row";
    tr.append(th, ...[1.5, 2, 3].map((times) => {
      const power = Stats.ratePower(rate, times, base[i], total - base[i], 0.05 / unitNames.length);
      return make("td", `${Math.round(power * 100)}%`, power >= 0.8 ? "is-hit" : "");
    }));
    return tr;
  }));
}

const ANSWERS = {
  reports: "Unit C looks like the problem, with 46 of 117 reports. This is the count most people would bring to the meeting.",
  events: "Counting each event once drops Unit C from 46 to 28. Its officers often write more than one report on the same event.",
  rate: "Adjusted for how many people live there, Unit C is average. Unit E is about twice the jail average, and its whole likely range sits above it."
};

function draw() {
  const data = measure();
  hideChartTip();
  document.querySelectorAll("[data-mode]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === view.mode)));
  byId("chart-title").textContent = { reports: "Reports written", events: "Separate events", rate: "Events per 1,000 people per day" }[view.mode];
  byId("answer").textContent = view.type === "All" ? ANSWERS[view.mode]
    : `${view.type}: ${data.rows.length} in total. Splitting by type leaves small counts, so treat differences between units with care.`;
  byId("stat-total").textContent = data.rows.length;
  byId("unit-rows").replaceChildren(...data.units.map((u) => {
    const tr = document.createElement("tr");
    const th = make("th", `Unit ${u.unit}`); th.scope = "row";
    tr.append(th, make("td", UNIT_POPULATION[u.unit]), make("td", u.count), make("td", u.rate.toFixed(1)), make("td", `${u.low.toFixed(1)} to ${u.high.toFixed(1)}`));
    return tr;
  }));
  const showP = (p) => (p < 0.001 ? "under 0.001" : p < 0.1 ? p.toFixed(3) : p.toFixed(2));
  byId("test-rows").replaceChildren(...data.units.map((u) => {
    const tr = document.createElement("tr");
    const th = make("th", `Unit ${u.unit}`); th.scope = "row";
    const last = make("td"); last.append(make("span", u.adjusted < 0.05 ? "Different" : "No clear difference", u.adjusted < 0.05 ? "flag" : "quiet"));
    tr.append(th, make("td", u.ratio === null ? "–" : `${u.ratio.toFixed(2)}×`), make("td", showP(u.p)), make("td", showP(u.adjusted)), make("td", u.steady.toFixed(1)), last);
    return tr;
  }));
  byId("test-warning").hidden = view.mode !== "reports";
  drawBars(data);
  drawTimes(data);
}

document.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", () => { view.mode = b.dataset.mode; draw(); }));
byId("type").addEventListener("change", (e) => { view.type = e.target.value; draw(); });
onWidthChange(() => { draw(); drawWeeks(); });
draw();
drawWeeks();
drawPower();
