// Austin auto theft: map, trend, timing and the prediction test.
const SECTORS = { AD: "Adam", AP: "Airport", BA: "Baker", CH: "Charlie", DA: "David", ED: "Edward", FR: "Frank", GE: "George", HE: "Henry", ID: "Ida" };
const DAYS_OF_WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const STEPS = [[1, "1 to 2"], [3, "3 to 5"], [6, "6 to 10"], [11, "11 to 20"], [21, "21 or more"]];
const PICK_SHARE = 0.05;
const map = { mode: "count", year: 4, crime: "auto", chosen: null };
let areas = [];
let data = null;
let saved = null;

const add = (a, b) => a + b;
const column = (year) => areas.map((a) => (data.crime.places[a.id] || [0, 0, 0, 0, 0])[year]);
const percent = (n, digits = 0) => `${(n * 100).toFixed(digits)}%`;
const monthName = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
function yearLabel(w) {
  const end = new Date(`${data.starts[w + 1]}T00:00:00Z`);
  end.setUTCDate(0);
  return `${monthName(data.starts[w])} to ${monthName(end.toISOString().slice(0, 10))}`;
}

// The boundary file stores each ring as a start point and small steps to save space.
function outline(rings, scale) {
  return rings.map((ring) => {
    let [x, y] = ring;
    let path = `M${x / scale} ${y / scale}`;
    for (let i = 2; i < ring.length; i += 2) { x += ring[i]; y += ring[i + 1]; path += `L${x / scale} ${y / scale}`; }
    return `${path}Z`;
  }).join("");
}

function hotSpots(year) {
  const z = GeoStats.giStar(column(year), areas.map((a) => a.near));
  return { z, hot: GeoStats.discoveries(z.map(GeoStats.normalUpper)) };
}

// Four ways to choose areas before the year begins, using only earlier years.
function methods(year) {
  const past = (back) => column(year - back);
  const [one, two, three] = [past(1), past(2), past(3)];
  return [
    ["Average of three years", one.map((v, i) => v + two[i] + three[i])],
    ["Last year only", one],
    ["Recent years count double", one.map((v, i) => v * 4 + two[i] * 2 + three[i])],
    ["Hot spot score (Gi*)", GeoStats.giStar(one, areas.map((a) => a.near))]
  ];
}
const pickCount = () => Math.ceil(areas.length * PICK_SHARE);

function drawMap() {
  const values = column(map.year);
  const { z, hot } = hotSpots(map.year);
  const picks = new Set(map.year >= 3 ? GeoStats.top(methods(map.year)[0][1], pickCount()) : []);
  areas.forEach((area, i) => {
    const step = STEPS.filter(([from]) => values[i] >= from).length;
    let name = `area step-${step}`;
    if (map.mode === "hot") name = `area ${hot.has(i) ? "is-hot" : "step-0"}`;
    if (map.mode === "picks") name = `area ${picks.has(i) ? "is-pick" : `step-${step}`}`;
    if (map.chosen === i) name += " is-chosen";
    area.node.setAttribute("class", name);
    area.tip = [`${SECTORS[area.sector] || area.sector} sector${area.district === "?" ? "" : `, council district ${area.district}`}`, `${values[i]} ${values[i] === 1 ? "report" : "reports"}`, `Hot spot score ${z[i].toFixed(1)}`];
  });
  if (map.chosen !== null) areas[map.chosen].node.parentNode.append(areas[map.chosen].node);
  const legend = map.mode === "hot" ? [["is-hot", `Hot spot, ${hot.size} areas`], ["step-0", "Not a hot spot"]]
    : [...(map.mode === "picks" ? [["is-pick", `Picked in advance, ${picks.size} areas`]] : []), ["step-0", "None"], ...STEPS.map(([, label], i) => [`step-${i + 1}`, label])];
  byId("map-legend").replaceChildren(...legend.map(([name, label]) => { const li = make("li"); li.append(make("span", null, `swatch ${name}`), document.createTextNode(label)); return li; }));
  const caught = [...picks].reduce((s, i) => s + values[i], 0) / values.reduce(add, 0);
  byId("map-note").textContent = {
    count: `Reports by census block group, ${yearLabel(map.year)}.`,
    hot: "Areas where the block group and its neighbors together sit well above the city average, after correcting for testing them all.",
    picks: map.year >= 3 ? `Chosen from the three years before. They went on to hold ${percent(caught, 1)} of the reports.` : "Needs three earlier years. Choose one of the last two."
  }[map.mode];
}

function drawChosen() {
  const box = byId("area-details");
  if (map.chosen === null) { box.replaceChildren(make("p", "Choose an area on the map to see its five years.", "panel-note")); return; }
  const area = areas[map.chosen];
  const counts = data.crime.places[area.id] || [0, 0, 0, 0, 0];
  const most = Math.max(1, ...counts);
  const list = make("dl", null, "year-bars");
  counts.forEach((n, w) => {
    const row = make("div");
    const bar = make("span");
    bar.style.width = `${(n / most) * 100}%`;
    const cell = make("dd", null);
    cell.append(bar, make("b", n));
    row.append(make("dt", `To ${monthName(data.starts[w + 1].replace(/-12-/, "-11-"))}`), cell);
    list.append(row);
  });
  box.replaceChildren(make("h4", `${SECTORS[area.sector] || area.sector} sector`), make("p", `Block group 48${area.id}, ${area.km2} km², council district ${area.district}`, "panel-note"), list);
}

function drawTrend() {
  const box = byId("trend-chart");
  const months = data.crime.month;
  const width = Math.max(300, box.clientWidth);
  const height = 250;
  const m = { top: 14, right: 12, bottom: 30, left: 42 };
  const top = Math.ceil(Math.max(...months) / 100) * 100;
  const slot = (width - m.left - m.right) / 60;
  const y = (v) => height - m.bottom - (v / top) * (height - m.top - m.bottom);
  const chart = svgNode("svg", { viewBox: `0 0 ${width} ${height}`, width, height, role: "img", "aria-label": `Reports each month, from ${months[0]} in ${monthName(data.starts[0])} to ${months[59]} in the last month.` });
  const step = top > 600 ? 200 : 100;
  for (let v = 0; v <= top; v += step) {
    chart.append(svgNode("line", { x1: m.left, x2: width - m.right, y1: y(v), y2: y(v), class: "grid" }));
    chart.append(svgNode("text", { x: m.left - 8, y: y(v) + 4, "text-anchor": "end", class: "chart-axis" }, v));
  }
  const start = new Date(`${data.starts[0]}T00:00:00Z`);
  months.forEach((n, i) => {
    const date = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1));
    const x = m.left + i * slot;
    chart.append(svgNode("rect", { x: x + slot * 0.1, y: y(n), width: slot * 0.8, height: y(0) - y(n), class: i >= 48 ? "count-bar top" : "count-bar" }));
    if (date.getUTCMonth() === 0) chart.append(svgNode("text", { x, y: height - 10, class: "chart-axis" }, date.getUTCFullYear()));
    const hit = svgNode("rect", { x, y: m.top, width: slot, height: height - m.top - m.bottom, class: "hit" });
    addTip(hit, [date.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" }), `${n} reports`]);
    chart.append(hit);
  });
  box.replaceChildren(chart);
}

function drawTimes() {
  const slots = data.crime.latest.map((n, i) => n + data.crime.before[i]);
  const blocks = [...Array(8)].map((_, i) => i * 3);
  const cells = DAYS_OF_WEEK.map((_, d) => blocks.map((h) => slots[d * 24 + h] + slots[d * 24 + h + 1] + slots[d * 24 + h + 2]));
  const most = Math.max(...cells.flat());
  const least = Math.min(...cells.flat());
  byId("time-rows").replaceChildren(...DAYS_OF_WEEK.map((day, d) => {
    const tr = make("tr");
    const th = make("th", day); th.scope = "row"; tr.append(th);
    cells[d].forEach((n) => {
      const td = make("td", n);
      const share = (n - least) / (most - least || 1);
      td.style.setProperty("--fill", `${Math.round(share * 85)}%`);
      if (share > 0.65) td.className = "is-strong";
      tr.append(td);
    });
    return tr;
  }));
  const midnightHour = DAYS_OF_WEEK.reduce((s, _, d) => s + slots[d * 24], 0);
  byId("time-note").textContent = `All five years. ${data.crime.midnight.toLocaleString("en-US")} reports are stamped exactly 00:00, which is ${percent(data.crime.midnight / midnightHour)} of the midnight hour. Many of those are probably a default for “time unknown.”`;
}

function drawTests() {
  const rows = [];
  const kept = [3, 4].map((year) => {
    const actual = column(year);
    const sizes = areas.map((a) => a.km2);
    const list = methods(year).map(([name, scores]) => [name, GeoStats.backtest(scores, actual, sizes, pickCount())]);
    list.push(["Best possible, in hindsight", GeoStats.backtest(actual, actual, sizes, pickCount())]);
    return list;
  });
  kept[0].forEach(([name, first], i) => {
    const second = kept[1][i][1];
    const tr = make("tr");
    const th = make("th", name); th.scope = "row";
    tr.append(th, make("td", percent(first.caught, 1)), make("td", percent(second.caught, 1)), make("td", percent(second.land, 1)), make("td", second.index.toFixed(1)));
    if (i === 0) tr.className = "is-picked";
    if (i === 4) tr.className = "is-limit";
    rows.push(tr);
  });
  byId("test-rows").replaceChildren(...rows);
  byId("pick-count").textContent = pickCount();
}

const LINES = ["curve-a", "curve-b", "curve-c", "curve-d"];
function drawCurves() {
  const actual = column(4);
  const sets = [...methods(4).map(([name, scores], i) => [name, GeoStats.captureCurve(scores, actual), LINES[i]]), ["Best possible, in hindsight", GeoStats.captureCurve(actual, actual), "curve-best"]];
  const limit = Math.round(areas.length * 0.2);
  const box = byId("curve-chart");
  const width = Math.max(280, box.clientWidth);
  const height = 300;
  const m = { top: 12, right: 14, bottom: 40, left: 46 };
  const x = (i) => m.left + (i / limit) * (width - m.left - m.right);
  const y = (v) => height - m.bottom - (v / 0.6) * (height - m.top - m.bottom);
  const chart = svgNode("svg", { viewBox: `0 0 ${width} ${height}`, width, height, role: "img", "aria-label": `Share of reports caught when 5% of areas are picked: ${sets.map(([name, c]) => `${name} ${percent(c[pickCount()], 1)}`).join(", ")}.` });
  [0, 0.2, 0.4, 0.6].forEach((v) => {
    chart.append(svgNode("line", { x1: m.left, x2: width - m.right, y1: y(v), y2: y(v), class: "grid" }));
    chart.append(svgNode("text", { x: m.left - 8, y: y(v) + 4, "text-anchor": "end", class: "chart-axis" }, percent(v)));
  });
  [0, 0.05, 0.1, 0.15, 0.2].forEach((v) => chart.append(svgNode("text", { x: x(v * areas.length), y: height - 20, "text-anchor": "middle", class: "chart-axis" }, percent(v))));
  chart.append(svgNode("text", { x: (m.left + width - m.right) / 2, y: height - 4, "text-anchor": "middle", class: "chart-axis" }, "Share of areas picked"));
  chart.append(svgNode("line", { x1: x(0), y1: y(0), x2: x(limit), y2: y(limit / areas.length), class: "curve-random" }));
  chart.append(svgNode("line", { x1: x(pickCount()), x2: x(pickCount()), y1: m.top, y2: height - m.bottom, class: "average-line" }));
  sets.forEach(([, curve, name]) => chart.append(svgNode("path", { d: curve.slice(0, limit + 1).map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(""), class: `curve ${name}` })));
  for (let i = 1; i <= limit; i += 1) {
    const hit = svgNode("rect", { x: x(i - 0.5), y: m.top, width: x(1) - x(0), height: height - m.top - m.bottom, class: "hit" });
    addTip(hit, [`${i} areas, ${percent(i / areas.length, 1)}`, ...sets.map(([name, c]) => `${name}: ${percent(c[i], 1)}`)]);
    chart.append(hit);
  }
  box.replaceChildren(chart);
  byId("curve-legend").replaceChildren(...sets.map(([name, , line]) => { const li = make("li"); li.append(make("span", null, `line-key ${line}`), document.createTextNode(name)); return li; }));
}

function drawGaps() {
  const point = (n) => `${n < 0 ? "−" : "+"}${Math.abs(n * 100).toFixed(1)}`;
  const years = [3, 4].map((year) => {
    const actual = column(year);
    const [base, ...others] = methods(year).map(([name, scores]) => [name, GeoStats.top(scores, pickCount())]);
    return others.map(([name, list]) => ({ name, ...GeoStats.compareLists(base[1], list, actual) }));
  });
  byId("gap-rows").replaceChildren(...years[0].map((first, i) => {
    const second = years[1][i];
    const clear = [first, second].every((r) => r.low > 0) || [first, second].every((r) => r.high < 0);
    const tr = make("tr");
    const th = make("th", first.name); th.scope = "row";
    const last = make("td"); last.append(make("span", clear ? (first.low > 0 ? "Average is better" : "Average is worse") : "Tie", clear ? "flag" : "quiet"));
    tr.append(th, ...[first, second].map((r) => make("td", `${point(r.gap)} (${point(r.low)} to ${point(r.high)})`)), last);
    return tr;
  }));
}

function drawStats() {
  const total = data.crime.total;
  const values = column(4);
  const change = total[4] / total[3] - 1;
  byId("stat-total").textContent = total[4].toLocaleString("en-US");
  byId("stat-change").textContent = `${change > 0 ? "+" : "−"}${Math.abs(change * 100).toFixed(0)}%`;
  byId("stat-half").textContent = percent(GeoStats.areasHolding(values, 0.5) / areas.length);
  const cluster = GeoStats.moran(values, areas.map((a) => a.near));
  byId("stat-moran").textContent = cluster.i.toFixed(2);
  byId("stat-moran").title = `p = ${cluster.p.toFixed(3)}`;
}

function draw() {
  hideChartTip();
  document.querySelectorAll("[data-map]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.map === map.mode)));
  drawMap(); drawChosen(); drawTrend(); drawTimes(); drawTests(); drawCurves(); drawGaps(); drawStats();
}

function buildMap(file) {
  const chart = svgNode("svg", { viewBox: `0 0 ${file.width} ${file.height}`, role: "img", "aria-label": "Map of Austin by census block group. The table below lists the busiest areas." });
  const layer = svgNode("g");
  areas = file.areas.map(([id, sector, district, km2, near, rings], i) => {
    const node = svgNode("path", { d: outline(rings, file.scale) });
    const area = { id, sector, district, km2, near, node, tip: [] };
    addTip(node, () => area.tip);
    node.addEventListener("click", () => { map.chosen = i; drawMap(); drawChosen(); });
    layer.append(node);
    return area;
  });
  chart.append(layer);
  file.places.forEach(([name, x, y]) => {
    chart.append(svgNode("circle", { cx: x, cy: y, r: 6, class: "map-dot" }));
    chart.append(svgNode("text", { x: x + 12, y: y + 8, class: "map-label" }, name));
  });
  byId("map-box").replaceChildren(chart);
}

function fillAreaTable() {
  const values = column(map.year);
  byId("area-rows").replaceChildren(...GeoStats.top(values, 12).map((i) => {
    const area = areas[i];
    const counts = data.crime.places[area.id] || [0, 0, 0, 0, 0];
    const tr = make("tr");
    const th = make("th"); th.scope = "row";
    const button = make("button", `48${area.id}`, "link-button");
    button.type = "button";
    button.addEventListener("click", () => { map.chosen = i; drawMap(); drawChosen(); byId("map-title").scrollIntoView({ block: "start" }); });
    th.append(button);
    tr.append(th, make("td", SECTORS[area.sector] || area.sector), ...counts.map((n) => make("td", n)));
    return tr;
  }));
}

function use(next, message) {
  data = next;
  draw(); fillAreaTable();
  byId("data-status").textContent = message;
  byId("data-status").classList.remove("is-error");
}

function fail(message) {
  byId("data-status").textContent = message;
  byId("data-status").classList.add("is-error");
}

// Other crimes and newer months come straight from the city, in the reader's browser.
async function askCity(crime, last) {
  const controls = document.querySelectorAll("#workspace select, #refresh");
  controls.forEach((c) => { c.disabled = true; });
  byId("data-status").classList.remove("is-error");
  byId("data-status").textContent = "Asking the city’s open data portal. This can take 20 seconds.";
  try {
    const starts = AustinData.windowsEnding(last);
    const grouped = AustinData.group(await AustinData.pull(crime, starts), starts);
    const total = grouped.total.reduce(add, 0);
    use({ starts, crime: grouped }, `${AustinData.CRIMES[crime].name}, straight from the city just now: ${total.toLocaleString("en-US")} reports.`);
  } catch (error) {
    fail(`The city portal could not be reached (${error.message}). Showing the saved copy of auto theft.`);
    map.crime = "auto"; byId("crime").value = "auto";
    data = saved; draw(); fillAreaTable();
  }
  controls.forEach((c) => { c.disabled = false; });
}
function lastFullMonth() {
  const now = new Date();
  // Reports keep arriving for weeks, so leave at least 20 days before counting a month.
  const back = now.getUTCDate() >= 20 ? 1 : 2;
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1)).toISOString().slice(0, 7);
}
const savedMessage = () => `Saved copy from ${new Date(`${saved.pulled}T00:00:00Z`).toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" })}. The finding below uses these numbers.`;

document.querySelectorAll("[data-map]").forEach((b) => b.addEventListener("click", () => {
  map.mode = b.dataset.map;
  if (map.mode === "picks" && map.year < 3) { map.year = 4; byId("year").value = "4"; }
  document.querySelectorAll("[data-map]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  drawMap(); fillAreaTable();
}));
byId("year").addEventListener("change", (e) => { map.year = Number(e.target.value); drawMap(); fillAreaTable(); });
byId("crime").addEventListener("change", (e) => {
  map.crime = e.target.value;
  if (map.crime === "auto") use(saved, savedMessage()); else askCity(map.crime, saved.starts[5].slice(0, 5) + "11");
});
byId("refresh").addEventListener("click", () => askCity(map.crime, lastFullMonth()));
onWidthChange(() => { if (data) { drawTrend(); drawCurves(); } });

Promise.all(["data/austin-areas.json", "data/austin-auto-theft.json"].map((u) => fetch(u).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })))
  .then(([shapes, file]) => {
    saved = { pulled: file.pulled, starts: file.starts, crime: file.crimes.auto };
    data = saved;
    buildMap(shapes);
    [...byId("year").options].forEach((o) => { o.textContent = yearLabel(Number(o.value)); });
    use(saved, savedMessage());
  })
  .catch(() => fail("The map data did not load. Try reloading the page."));
