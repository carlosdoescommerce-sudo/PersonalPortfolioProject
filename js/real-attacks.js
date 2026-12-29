// Real Attack Test: shows the scores and every recording from data/real-attacks.json.
const COLLECTIONS = [
  { key: "practice", name: "Practice", by: "OTRF Security-Datasets", seen: ["round1", "round2"] },
  { key: "final", name: "Second test", by: "EVTX-ATTACK-SAMPLES", seen: ["round2"] },
  { key: "third", name: "Third test", by: "Splunk attack_data", seen: [] }
];
const RULE_SETS = [
  { key: "older", name: "My 6 older rules", mark: "mark-older" },
  { key: "round1", name: "My 42 rules, version 1", mark: "mark-one" },
  { key: "round2", name: "My 65 rules, version 2", mark: "mark-two" },
  { key: "public", name: "Public Sigma rules", mark: "mark-public" }
];
const MACHINES = { "win7-x86": "Windows 7", "win10-client": "Windows 10", "win2022-evtx": "Server 2022", "win11-client": "Windows 11", "win11-client-2023": "Windows 11, 2023", "win2022-ad": "Server 2022, domain controller", "win2022-0-20348-azure": "Server 2022, cloud" };
const HELD_BACK = ["win11-client", "win11-client-2023", "win2022-ad", "win2022-0-20348-azure"];
const MEASURES = {
  any: "A recording counts as caught when at least one medium or high alert fires.",
  high: "Only high and critical alerts count. These are the ones an analyst opens first.",
  named: "The alert also has to name the right tactic, or the right technique in the third test. This is the stricter score."
};
const whole = (n) => n.toLocaleString("en-US");
const REPO = "https://github.com/carlosdoescommerce-sudo/PersonalPortfolioProject/blob/main/detections/real-attacks/round-2/";
const view = { measure: "any", collection: 2, show: "all", text: "" };
let results;

function drawScores() {
  byId("measure-note").textContent = MEASURES[view.measure];
  const box = byId("score-chart");
  const width = Math.max(300, box.clientWidth);
  const small = width < 560;
  const m = { top: 24, right: 52, bottom: 30, left: small ? 12 : 190 };
  const slot = small ? 46 : 30;
  const gap = 46;
  const height = m.top + m.bottom + COLLECTIONS.length * (RULE_SETS.length * slot + gap) - 8;
  const x = (v) => m.left + v * (width - m.left - m.right);
  const chart = svgNode("svg", { viewBox: `0 0 ${width} ${height}`, width, height, role: "img", "aria-label": "Share of recordings caught by each rule set in each collection. The table below lists the values." });
  [0, 0.25, 0.5, 0.75, 1].forEach((v) => {
    chart.append(svgNode("line", { x1: x(v), x2: x(v), y1: m.top, y2: height - m.bottom, class: "grid" }));
    chart.append(svgNode("text", { x: x(v), y: height - 10, "text-anchor": "middle", class: "chart-axis" }, `${v * 100}%`));
  });
  const rows = [];
  let y = m.top;
  COLLECTIONS.forEach((c) => {
    const score = results.scores[c.key];
    chart.append(svgNode("text", { x: small ? m.left : 0, y: y + 14, class: "chart-label strong halo" }, `${c.name}: ${score.recordings} recordings`));
    y += 28;
    RULE_SETS.forEach((r) => {
      const [k, n, low, high] = score.sets[r.key][view.measure];
      const cy = y + (small ? 30 : slot / 2);
      const known = c.seen.includes(r.key);
      chart.append(svgNode("text", small ? { x: m.left, y: y + 14, class: "chart-axis halo" } : { x: m.left - 14, y: cy + 4, "text-anchor": "end", class: "chart-axis" }, r.name));
      chart.append(svgNode("line", { x1: x(low), x2: x(high), y1: cy, y2: cy, class: `range-line ${r.mark}` }));
      const at = x(k / n);
      chart.append(r.key === "public" ? svgNode("path", { d: `M${at} ${cy - 8}l8 8l-8 8l-8 -8Z`, class: `score-dot ${r.mark}` })
        : svgNode("circle", { cx: at, cy, r: 6.5, class: `score-dot ${r.mark}${known ? " known" : ""}` }));
      chart.append(svgNode("text", { x: x(high) + 10, y: cy + 4, class: "chart-label halo" }, `${Math.round((k / n) * 100)}%`));
      const hit = svgNode("rect", { x: 0, y, width, height: slot, class: "hit" });
      addTip(hit, [r.name, `${k} of ${n} recordings, ${Math.round((k / n) * 100)}%`, `Likely range ${Math.round(low * 100)}% to ${Math.round(high * 100)}%`, known ? "Built using these recordings" : r.key === "public" ? "Written by many people, who may have seen them" : "Never saw these recordings"]);
      chart.append(hit);
      rows.push([`${c.name}, ${r.name.toLowerCase()}`, `${k} of ${n}`, `${Math.round((k / n) * 100)}%`, `${Math.round(low * 100)}% to ${Math.round(high * 100)}%`, known ? "Yes" : r.key === "public" ? "Unknown" : "No"]);
      y += slot;
    });
    y += gap - 28;
  });
  box.replaceChildren(chart);
  byId("score-rows").replaceChildren(...rows.map(([name, ...cells]) => {
    const tr = make("tr");
    const th = make("th", name); th.scope = "row";
    tr.append(th, ...cells.map((c) => make("td", c)));
    return tr;
  }));
}

const FILTERS = { all: () => true, mine: (r) => r[2].length > 0, missed: (r) => !r[2].length, gap: (r) => !r[2].length && r[4] > 0, nobody: (r) => !r[2].length && !r[4], only: (r) => r[2].length > 0 && !r[4] };

function drawRecordings() {
  const inSet = results.recordings.filter((r) => r[0] === view.collection);
  const words = view.text.toLowerCase().split(/\s+/).filter(Boolean);
  const rows = inSet.filter(FILTERS[view.show]).filter((r) => {
    const text = `${r[1]} ${r[2].map((i) => results.rules[i].title).join(" ")}`.toLowerCase().replace(/_/g, " ");
    return words.every((w) => text.includes(w.replace(/_/g, " ")));
  });
  byId("recording-count").textContent = `${rows.length} of ${inSet.length} recordings`;
  byId("recording-rows").replaceChildren(...rows.map(([, name, mine, , open]) => {
    const tr = make("tr");
    const [folder, ...rest] = name.split("/");
    const th = make("th", (rest.join(" / ") || folder).replace(/_/g, " ")); th.scope = "row";
    const found = make("td", mine.length ? "" : "Missed", mine.length ? "" : "is-missed");
    if (mine.length) found.textContent = mine.slice(0, 3).map((i) => results.rules[i].title).join("; ") + (mine.length > 3 ? `; and ${mine.length - 3} more` : "");
    tr.append(th, make("td", folder.replace(/_/g, " ")), found, make("td", open || "Missed", open ? "" : "is-missed"));
    return tr;
  }));
}

function drawNoise() {
  const total = (k) => HELD_BACK.reduce((s, m) => s + results.noise[k][m], 0);
  const row = (name, cells, strong) => {
    const tr = make("tr", null, strong ? "total-row" : "");
    const th = make("th", name); th.scope = "row";
    tr.append(th, ...cells.map((n) => make("td", whole(n))));
    return tr;
  };
  byId("noise-rows").replaceChildren(...HELD_BACK.map((m) => row(MACHINES[m], ["round1", "round2", "public"].map((k) => results.noise[k][m]))), row("All four", ["round1", "round2", "public"].map(total), true));
}

function drawRules() {
  const rows = [...results.rules].sort((a, b) => b.caught[2] - a.caught[2] || b.caught[1] - a.caught[1] || a.title.localeCompare(b.title));
  byId("rule-list").replaceChildren(...rows.map((r) => {
    const tr = make("tr");
    const th = make("th"); th.scope = "row";
    const a = make("a", r.title, "inline-link");
    a.href = `${REPO}${r.file}.yml`; a.target = "_blank"; a.rel = "noopener";
    th.append(a);
    tr.append(th, make("td", r.level), make("td", r.techniques.join(", ")), ...r.caught.map((n) => make("td", n || "·")), make("td", r.normal || "·"));
    return tr;
  }));
}

fetch("data/real-attacks.json").then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((loaded) => {
  results = loaded;
  document.querySelectorAll("[data-measure]").forEach((b) => b.addEventListener("click", () => {
    view.measure = b.dataset.measure;
    document.querySelectorAll("[data-measure]").forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
    drawScores();
  }));
  byId("collection").addEventListener("change", (e) => { view.collection = Number(e.target.value); drawRecordings(); });
  byId("show").addEventListener("change", (e) => { view.show = e.target.value; drawRecordings(); });
  byId("find").addEventListener("input", (e) => { view.text = e.target.value; drawRecordings(); });
  drawScores();
  drawRecordings();
  drawNoise();
  drawRules();
  onWidthChange(drawScores);
}).catch(() => { byId("measure-note").textContent = "The results did not load. Refresh the page to try again."; });
