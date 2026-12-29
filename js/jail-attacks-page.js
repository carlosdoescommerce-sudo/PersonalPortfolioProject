// New York City Jail Attacks: draws the page from data/nyc-jails.json.
const JAILS = { RNDC: "Robert N. Davoren", GRVC: "George R. Vierno", OBCC: "Otis Bantum", AMKC: "Anna M. Kross", EMTC: "Eric M. Taylor", RESH: "Rose M. Singer ESH" };
// Average number of people held in each city fiscal year, from the Mayor's Management Reports.
const PUBLISHED = { 2019: 7938, 2020: 5841, 2021: 4961, 2022: 5559, 2023: 5873, 2024: 6206, 2025: 6823, 2026: 6954 };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WHY = {
  any: "Compared with days picked from the whole period. This mixes calm years with violent ones, so it makes attacks look contagious.",
  month: "Compared with other days in the same month at the same jail. This is the fair test.",
  fortnight: "Compared with other days in the same two weeks. Stricter, but it can also hide a real effect that lasts longer than two weeks."
};
const state = { jail: "all", kind: "any" };
const tidy = (n) => n.toLocaleString("en-US");
let data;
let starts;
let split;

function axis(chart, m, width, height, y, marks, label = (v) => v) {
  marks.forEach((v) => {
    chart.append(svgNode("line", { x1: m.left, x2: width - m.right, y1: y(v), y2: y(v), class: "grid" }));
    chart.append(svgNode("text", { x: m.left - 8, y: y(v) + 4, "text-anchor": "end", class: "chart-axis" }, label(v)));
  });
}

function drawRates() {
  const people = JailAttacks.population(data.admitted, data.discharged, PUBLISHED, [2018, 1]);
  const counts = JailAttacks.perMonth(Object.values(data.attacks).flat(), starts);
  const { steps } = JailAttacks.rateSteps(counts, people);
  const rates = counts.map((c, i) => (c / people[i]) * 1000);
  const box = byId("rate-chart");
  const width = Math.max(300, box.clientWidth);
  const height = 300;
  const m = { top: 26, right: 12, bottom: 30, left: 30 };
  const x = (i) => m.left + (i / counts.length) * (width - m.left - m.right);
  const y = (v) => height - m.bottom - (v / 12) * (height - m.top - m.bottom);
  const name = (i) => `${MONTHS[i % 12]} ${2018 + Math.floor(i / 12)}`;
  const chart = svgNode("svg", { viewBox: `0 0 ${width} ${height}`, width, height, role: "img",
    "aria-label": `Attacks per 1,000 people held, each month. ${steps.map((s) => `${name(s.start)} to ${name(s.end - 1)}: ${s.rate.toFixed(1)}`).join(". ")}.` });
  axis(chart, m, width, height, y, [0, 3, 6, 9, 12]);
  for (let i = 0; i < counts.length; i += 12) if (width > 480 || i % 24 === 0) chart.append(svgNode("text", { x: x(i), y: height - 10, class: "chart-axis" }, 2018 + i / 12));
  chart.append(svgNode("path", { d: rates.map((r, i) => `${i ? "L" : "M"}${x(i + 0.5)} ${y(r)}`).join(""), class: "week-line faint" }));
  steps.forEach((s) => {
    chart.append(svgNode("line", { x1: x(s.start), x2: x(s.end), y1: y(s.rate), y2: y(s.rate), class: "step-line" }));
    chart.append(svgNode("text", { x: x(s.start) + 4, y: y(s.rate) - 9, class: "chart-label strong halo" }, s.rate.toFixed(1)));
  });
  rates.forEach((r, i) => {
    const hit = svgNode("rect", { x: x(i), y: m.top, width: x(1) - x(0), height: height - m.top - m.bottom, class: "hit" });
    addTip(hit, [name(i), `${counts[i]} attacks`, `about ${tidy(Math.round(people[i]))} people held`, `${r.toFixed(1)} per 1,000 people`]);
    chart.append(hit);
  });
  box.replaceChildren(chart);
  byId("rate-rows").replaceChildren(...steps.map((s) => {
    const tr = make("tr");
    const th = make("th", `${name(s.start)} to ${name(s.end - 1)}`); th.scope = "row";
    tr.append(th, make("td", tidy(s.count)), make("td", s.rate.toFixed(1)));
    return tr;
  }));
}

function drawFollow() {
  const lists = state.jail === "all" ? Object.values(split).filter((d) => d.length >= 20) : [split[state.jail]];
  const result = JailAttacks.followTest(lists, state.kind, starts);
  const { seen, mean, p } = result.week;
  const more = (seen / mean - 1) * 100;
  const size = Math.abs(more) < 0.5 ? "no more" : `${Math.abs(more).toFixed(0)}% ${more > 0 ? "more" : "fewer"}`;
  byId("follow-answer").textContent = `${tidy(seen)} pairs of attacks were 1 to 7 days apart. Shuffled days give ${tidy(Math.round(mean))}, so the real count is ${size} than chance (p ${p <= 0.001 ? "≤ 0.001" : `= ${p.toFixed(p < 0.1 ? 3 : 2)}`}).`;
  byId("follow-why").textContent = WHY[state.kind];
  const box = byId("follow-chart");
  const width = Math.max(300, box.clientWidth);
  const height = 290;
  const m = { top: 26, right: 12, bottom: 44, left: 44 };
  const days = Array.from({ length: 28 }, (_, i) => i + 1);
  const top = Math.max(...days.map((g) => Math.max(result.real[g], result.byGap[g].high))) * 1.12;
  const step = [2, 5, 10, 20, 50, 100, 200, 500].find((s) => top / s <= 5) || 1000;
  const x = (g) => m.left + ((g - 0.5) / 28) * (width - m.left - m.right);
  const y = (v) => height - m.bottom - (v / top) * (height - m.top - m.bottom);
  const chart = svgNode("svg", { viewBox: `0 0 ${width} ${height}`, width, height, role: "img", "aria-label": `Pairs of attacks by days apart, 1 to 28, against the range from shuffled days. ${byId("follow-answer").textContent}` });
  axis(chart, m, width, height, y, Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => i * step));
  chart.append(svgNode("path", { d: `${days.map((g, i) => `${i ? "L" : "M"}${x(g)} ${y(result.byGap[g].high)}`).join("")}${[...days].reverse().map((g) => `L${x(g)} ${y(result.byGap[g].low)}`).join("")}Z`, class: "chance-band" }));
  days.forEach((g) => {
    const out = result.real[g] > result.byGap[g].high || result.real[g] < result.byGap[g].low;
    chart.append(svgNode("circle", { cx: x(g), cy: y(result.real[g]), r: 4.5, class: out ? "rate-dot top" : "rate-dot dark" }));
    if (g === 1 || g % 7 === 0) chart.append(svgNode("text", { x: x(g), y: height - 25, "text-anchor": "middle", class: "chart-axis" }, g));
    const hit = svgNode("rect", { x: x(g) - (x(2) - x(1)) / 2, y: m.top, width: x(2) - x(1), height: height - m.top - m.bottom, class: "hit" });
    addTip(hit, [`${g} day${g === 1 ? "" : "s"} apart`, `${tidy(result.real[g])} real pairs`, `${Math.round(result.byGap[g].mean)} expected by chance`, `chance range ${result.byGap[g].low} to ${result.byGap[g].high}`]);
    chart.append(hit);
  });
  chart.append(svgNode("text", { x: m.left, y: height - 6, class: "chart-axis" }, "Days between two attacks in the same jail"));
  box.replaceChildren(chart);
}

function drawHours() {
  const blocks = Array.from({ length: 8 }, (_, i) => [i * 3, i * 3 + 3]);
  const order = [1, 2, 3, 4, 5, 6, 0];
  const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const cells = order.map((d) => blocks.map(([a, b]) => data.hours[d].slice(a, b).reduce((s, n) => s + n, 0)));
  const most = Math.max(...cells.flat());
  const head = make("tr");
  const corner = make("th", "Day"); corner.scope = "col";
  head.append(corner, ...blocks.map(([a, b]) => { const th = make("th", `${a} to ${b}`); th.scope = "col"; return th; }));
  byId("hour-head").replaceChildren(head);
  byId("hour-rows").replaceChildren(...order.map((d, i) => {
    const tr = make("tr");
    const th = make("th", names[d]); th.scope = "row";
    tr.append(th, ...cells[i].map((n) => { const td = make("td", n); td.style.setProperty("--fill", `${Math.round((n / most) * 85)}%`); return td; }));
    return tr;
  }));
}

function drawForecast() {
  const table = Object.keys(split).sort().filter((k) => split[k].length >= 20).map((k) => JailAttacks.weekly(split[k], 465));
  const rules = [[1, "Last week"], [2, "Last 2 weeks"], [4, "Last 4 weeks"], [8, "Last 8 weeks"], [13, "Last 13 weeks"], [26, "Last 26 weeks"], [52, "Last 52 weeks"]];
  const runs = rules.map(([n, name]) => ({ n, name, early: JailAttacks.forecast(table, n, 52, 261), late: JailAttacks.forecast(table, n, 261, 465) }));
  const chosen = [...runs].sort((a, b) => a.early.miss - b.early.miss)[0];
  byId("rule-rows").replaceChildren(...runs.map((r) => {
    const tr = make("tr");
    const th = make("th", r.name); th.scope = "row";
    if (r === chosen) th.append(" ", make("span", "Chosen", "flag"));
    tr.append(th, make("td", r.early.miss.toFixed(3)), make("td", r.late.miss.toFixed(3)), make("td", `${Math.round(r.late.share * 100)}%`));
    return tr;
  }));
  byId("rule-best").textContent = `Naming the right two jails every single week would reach ${Math.round(chosen.late.best * 100)}%.`;
}

function press(name, value) {
  state[name] = value;
  document.querySelectorAll(`[data-${name}]`).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset[name] === value)));
  drawFollow();
}

fetch("data/nyc-jails.json").then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((loaded) => {
  data = loaded;
  starts = JailAttacks.monthStarts(data.from, data.to);
  split = JailAttacks.separate(data);
  const pick = byId("jail");
  Object.entries(JAILS).forEach(([code, name]) => { const o = make("option", `${name} (${code})`); o.value = code; pick.append(o); });
  pick.addEventListener("change", () => { state.jail = pick.value; drawFollow(); });
  document.querySelectorAll("[data-kind]").forEach((b) => b.addEventListener("click", () => press("kind", b.dataset.kind)));
  const draw = () => { drawRates(); drawFollow(); };
  draw();
  drawHours();
  drawForecast();
  onWidthChange(draw);
}).catch(() => { byId("follow-answer").textContent = "The jail data did not load. Refresh the page to try again."; });
