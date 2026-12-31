"use strict";

// Draws the six workbench pages. The records are in records.js, the reasoning
// rules in tradecraft.js and the finished examples in worked.js.

const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const PAGES = {
  index: ["Case Desk", "Current assignment"],
  cases: ["All Cases", "Browse assignments"],
  library: ["Source Library", "Search original records"],
  reports: ["Source Reporting", "Read, compare and rate"],
  analysis: ["Analysis", "Links, times and explanations"],
  brief: ["Intelligence Brief", "Judgments and next steps"]
};
const TOOLS = { links: "Link chart", timeline: "Timeline", origins: "Source chain", theories: "Explanations", findings: "Findings" };
const STEPS = [
  ["Requirements", "Read the supervisor’s question. Write down what decision the brief needs to support."],
  ["Planning and direction", "Decide which records could settle the question, and what you would need if they disagree."],
  ["Collection", "Open the records you were given. This exercise uses a fixed packet. You don’t collect live information."],
  ["Processing", "Put the records in order. Keep the time something happened apart from the time it was filed."],
  ["Analysis and production", "Test each explanation against every record. Save a judgment with the records that support it."],
  ["Dissemination", "Write for the supervisor who asked, then export the brief. Note the next question to answer."]
];

const page = document.body.dataset.page;
const query = new URLSearchParams(location.search);
const files = Object.entries(CASE_FILES);

function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
const wanted = query.get("case") || read("workbench:last", "payment");
const id = Object.hasOwn(CASE_FILES, wanted) ? wanted : "payment";
const file = CASE_FILES[id], records = file.records, total = records.length;
const storeKey = k => "workbench:v2:" + k;
const blank = () => ({ reviews: {}, drafts: {}, findings: [], draft: null, marks: {}, theories: {}, brief: {}, log: [], notes: "" });

// Saved work is treated like any other input. Marks and ratings outside the known
// values are dropped before anything is drawn.
function tidy(saved) {
  const state = Object.assign(blank(), saved && typeof saved === "object" ? saved : {});
  const size = file.theories.length;
  state.marks = Object.fromEntries(Object.entries(state.marks || {}).filter(([n, row]) => file.records[n - 1] && Array.isArray(row))
    .map(([n, row]) => [n, Array.from({ length: size }, (_, j) => ["C", "N", "I"].includes(row[j]) ? row[j] : "")]));
  state.reviews = Object.fromEntries(Object.entries(state.reviews || {}).filter(([n, r]) => file.records[n - 1] && r && RELIABILITY[r.rel] && CREDIBILITY[r.cred]));
  state.findings = (Array.isArray(state.findings) ? state.findings : []).filter(f => f && Array.isArray(f.sources))
    .map(f => ({ ...f, sources: f.sources.filter(n => file.records[n - 1]) }));
  state.log = Array.isArray(state.log) && state.log.every(x => x && typeof x.text === "string" && x.seal) ? state.log : [];
  return state;
}
let work = tidy(read(storeKey(id), {}));
try { localStorage.setItem("workbench:last", JSON.stringify(id)); } catch { /* storage may be off */ }

const valid = n => Number.isInteger(n) && n >= 1 && n <= total;
let current = Number(query.get("s")); if (!valid(current)) current = 1;
let other = Number(query.get("with")); if (!valid(other) || other === current) other = 0;
let tool = Object.hasOwn(TOOLS, query.get("view")) ? query.get("view") : "links";
let shelfCase = Object.hasOwn(CASE_FILES, query.get("file")) ? query.get("file") : "all";
let shelfType = "all", shelfText = query.get("who") || "", regText = "", regStatus = "All", order = "event", asOf = "", tour = 0;
let focus = query.get("ref") || "", local = false, zoom = 1, pan = [0, 0], drag = null;
const moved = {};
const names = file.names.map(([name]) => name);
const linked = mentions(file);

// Small building blocks
const url = (to, params = {}, caseId = id) => `${to}.html?${new URLSearchParams({ case: caseId, ...params })}`;
const link = (to, text, params, cls = "", caseId = id) => `<a${cls ? ` class="${cls}"` : ""} href="${esc(url(to, params, caseId))}">${esc(text)}</a>`;
const source = n => link("reports", records[n - 1].title, { s: n });
const card = (title, html) => `<section class="panel pad"><h2>${esc(title)}</h2>${html}</section>`;
const cap = (small, title) => `<div class="cap"><span class="k">${esc(small)}</span><h2>${esc(title)}</h2></div>`;
const button = (action, text, value = "", cls = "") => `<button type="button"${cls ? ` class="${cls}"` : ""} data-do="${action}" data-v="${esc(value)}">${esc(text)}</button>`;
const field = (key, title, value) => `<label for="${key}">${esc(title)}</label><textarea id="${key}">${esc(value)}</textarea>`;
const option = (v, t, chosen) => `<option value="${esc(v)}"${String(v) === String(chosen) ? " selected" : ""}>${esc(t)}</option>`;
const pick = (key, title, pairs, chosen) => `<label for="${key}">${esc(title)}</label><select id="${key}">${pairs.map(([v, t]) => option(v, t, chosen)).join("")}</select>`;
const fill = (el, pairs, chosen) => { SafeHtml.set(el, pairs.map(([v, t]) => option(v, t, chosen)).join("")); };
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

let timer;
function tell(text) {
  $("#notice").textContent = text;
  clearTimeout(timer);
  timer = setTimeout(() => { $("#notice").textContent = ""; }, 3500);
}
function save(event) {
  if (event) work.log = addLine(work.log, event, new Date().toISOString());
  try {
    localStorage.setItem(storeKey(id), JSON.stringify(work));
    $("#status").textContent = "Saved in this browser";
    if (event) tell(event);
  } catch {
    tell("This browser won’t save your work. Export the brief before you close it.");
  }
}
const hasWork = () => Object.keys(work.reviews).length || work.findings.length || Object.values(work.brief).some(Boolean) || Object.keys(work.marks).length;

function loadExample() {
  const w = WORKED[id];
  work = Object.assign(blank(), {
    notes: work.notes,
    reviews: Object.fromEntries(w.ratings.map(([rel, cred, why], i) => [i + 1, { rel, cred: String(cred), why }])),
    marks: Object.fromEntries(w.marks.map((row, i) => [i + 1, [...row]])),
    findings: structuredClone(w.findings),
    brief: { ...w.brief },
    log: work.log
  });
  save("Loaded the finished example");
}

// Frame around every page
function shell() {
  document.title = PAGES[page][0] + " | Corrections Intelligence Workbench";
  SafeHtml.set($("#rail"), `
    <a class="brand" href="${url("index")}"><img src="mark.svg" width="42" height="42" alt="">
      <span><b>Corrections Intelligence</b><small>Analytical Workbench</small></span></a>
    <div class="selected"><span class="k">Selected file</span><b>${esc(file.name)}</b></div>
    <nav aria-label="Workspace">${Object.entries(PAGES).map(([k, [title, note]], i) => `
      <a href="${esc(url(k))}"${k === page ? ' aria-current="page" class="on"' : ""}>${i + 1} &nbsp; ${title}<small>${note}</small></a>`).join("")}
    </nav>
    <div class="railfoot"><b>TRAINING EDITION</b><small>Fictional records. Drafts stay in this browser.</small>
      <a href="../notes/corrections-workbench.html">How it’s built</a><a href="../projects.html">Back to portfolio</a></div>`);
  SafeHtml.set($("#bar"), `<div class="line meta"><span>CASEWORK / ${esc(PAGES[page][0].toUpperCase())}</span><span id="status">Local workspace</span></div>`);
}

// Case desk
const progress = (key, state) => {
  const done = Object.keys(state.reviews || {}).length, size = CASE_FILES[key].records.length;
  const phase = done === size ? "Sources rated" : done || state.findings?.length ? "In review" : "Assigned";
  return `${phase} · ${done}/${size} rated`;
};
function exampleBar() {
  return `<div class="note example"><b>Short on time?</b> Load a finished example to see every rating, the explanation board and the brief filled in.
    <div class="row">${button("example", "Load the finished example")}${hasWork() ? button("clear", "Clear my work on this case") : ""}</div></div>`;
}
function showStep() {
  SafeHtml.set($("#step"), `<p class="k">Step ${tour + 1} of 6</p><h3>${STEPS[tour][0]}</h3><p>${STEPS[tour][1]}</p>
    <div class="row">${tour ? button("step", "Back", -1) : ""}${tour < 5 ? button("step", "Next", 1) : link("reports", "Open the first record", { s: 1 }, "btn primary")}</div>
    <small>Adapted from the <a href="https://www.fbi.gov/image-repository/intelligence-cycle-graphic.jpg/view">FBI intelligence cycle</a>.</small>`);
}
function drawDesk() {
  SafeHtml.set($("#queue"), `<p class="queue-note">Briefing times are local to each case.</p>` + files.map(([k, f]) => `
    <a class="entry${k === id ? " on" : ""}" href="${esc(url("index", {}, k))}"${k === id ? ' aria-current="true"' : ""}>
      ${k === id ? '<small class="current">Current assignment</small>' : ""}<b>${esc(f.name)}</b>
      <small>Requested by ${esc(f.owner)}</small><small>Brief due ${when(f.due)}</small>
      <span class="phase">${progress(k, k === id ? work : read(storeKey(k), {}))}</span></a>`).join("")
    + `<div class="pad">${link("cases", "Open case register", {}, "btn")}</div>`);
  SafeHtml.set($("#caseTitle"), cap(file.type, file.name));
  $("#background").textContent = file.background;
  $("#assignment").textContent = file.task;
  SafeHtml.set($("#people"), file.people.map(({ name, role, note }) => {
    const surname = name.split(" ").at(-1);
    return `<details><summary>${esc(name)} · ${esc(role)}</summary><p>${esc(note)}</p>${link("library", "Search this file for " + surname, { file: id, who: surname })}</details>`;
  }).join(""));
  SafeHtml.set($("#recipient"), `<b>Brief for ${esc(file.recipient)}, due ${when(file.due)}</b><br>${esc(file.deliver)}`);
  $("#progress").textContent = `${Object.keys(work.reviews).length} of ${total} records rated · ${plural(work.findings.length, "saved finding")}`;
  const next = records.findIndex((_, i) => !work.reviews[i + 1]) + 1;
  SafeHtml.set($("#actions"), (next ? link("reports", "Rate the next record", { s: next }, "btn primary") : link("brief", "Open the brief", {}, "btn primary"))
    + link("library", "Browse original records", { file: id }, "btn") + link("analysis", "Open timeline", { view: "timeline" }, "btn"));
  SafeHtml.set($("#example"), exampleBar());
  const rated = Object.entries(work.reviews).map(([n, r]) => [r, WORKED[id].ratings[n - 1]]);
  if (rated.length >= 5) {
    const grade = letter => "ABCDEF".indexOf(letter);
    const [who, what] = [agreement(rated.map(([mine, theirs]) => [grade(mine.rel), grade(theirs[0])]), 6), agreement(rated.map(([mine, theirs]) => [mine.cred - 1, theirs[1] - 1]), 6)];
    const say = (a, name) => `${name}: same grade on ${a.same} of ${a.n}${a.kappa === null ? "" : `, agreement ${a.kappa.toFixed(2)}`}`;
    $("#agree").textContent = `Your ratings beside the finished example. ${say(who, "Source")}. ${say(what, "Information")}. 1 is a perfect match and 0 is no better than chance.`;
  }
  SafeHtml.set($("#activity"), (work.log.length ? `<div class="item"><small>${plural(work.log.length, "line")}, each sealed with the one before it</small><div class="row">${button("checklog", "Check the log")}${work.log.length > 1 ? button("tamper", "Change an old line and check") : ""}</div><p id="log-result" role="status"></p></div>` : "")
    + work.log.slice(0, 4).map(x => `<div class="item"><small>${esc(new Date(x.at).toLocaleString())} · Your work</small><br>${esc(x.text)}</div>`).join("")
    + records.map((r, i) => [r, i + 1]).sort((a, b) => b[0].filed.localeCompare(a[0].filed)).slice(0, 3)
      .map(([r, n]) => `<div class="item"><small>${when(r.filed)} · Filed by ${esc(r.author)}</small><br>${source(n)}</div>`).join(""));
  SafeHtml.set($("#questions"), file.gaps.map(g => `<li>${esc(g)}</li>`).join(""));
  $("#notes").value = work.notes;
  showStep();
}
function drawCases() {
  SafeHtml.set($("#caseCards"), files.map(([k, f]) => `<section class="panel">${cap(f.type, f.name)}<div class="pad">
    <p>${esc(f.background)}</p><b>Brief for ${esc(f.recipient)}</b><p>${f.records.length} original records · due ${when(f.due)}</p>
    <div class="row">${link("index", "Open assignment", {}, "btn primary", k)}${link("library", "Browse packet", { file: k }, "btn", k)}</div></div></section>`).join(""));
}

// Source library
const everything = files.flatMap(([k, f]) => f.records.map((r, i) => ({ k, n: i + 1, r, caseName: f.name })));
function shelf() {
  const q = shelfText.trim().toLowerCase();
  const hits = everything.filter(({ k, r, caseName }) => (shelfCase === "all" || k === shelfCase) && (shelfType === "all" || r.type === shelfType)
    && [r.title, caseName, r.author, r.type, when(r.event), when(r.filed), r.body, ...r.index].join(" ").toLowerCase().includes(q));
  SafeHtml.set($("#libHits"), `<p role="status"><strong>${hits.length}</strong> matching ${hits.length === 1 ? "record" : "records"}</p>` + hits.map(({ k, n, r, caseName }) => `
    <article class="item"><span class="k">${esc(caseName)} · ${esc(r.type)}</span><b>${link("reports", r.title, { s: n }, "", k)}</b>
      <span class="meta">${esc(r.author)} · Filed ${when(r.filed)}</span><p>${esc(r.body.split("\n")[0])}</p></article>`).join("")
    + (hits.length ? "" : "<p>Try another word or clear the filters.</p>"));
  $("#packet").hidden = shelfCase === "all";
}
function drawLibrary() {
  fill($("#libFile"), [["all", "All cases"], ...files.map(([k, f]) => [k, f.name])], shelfCase);
  fill($("#libKind"), [["all", "All types"], ...[...new Set(everything.map(x => x.r.type))].sort().map(t => [t, t])], shelfType);
  $("#libSearch").value = shelfText;
  shelf();
}

// Source reporting
const plain = (k, n) => {
  const f = CASE_FILES[k], r = f.records[n - 1];
  return ["FICTIONAL TRAINING RECORD", f.name, r.title, `${r.type} | ${r.author}`, `Event: ${when(r.event)} 2026 | Filed: ${when(r.filed)} 2026`, "", r.body, "", ...r.index.map(x => "File index: " + x)].join("\n");
};
function register() {
  SafeHtml.set($("#reg"), records.map((r, i) => [r, i + 1]).filter(([r, n]) => (regStatus === "All" || (regStatus === "Rated") === !!work.reviews[n])
    && [r.title, r.author, r.body, when(r.event), when(r.filed)].join(" ").toLowerCase().includes(regText.toLowerCase())).map(([r, n]) => {
    const v = work.reviews[n];
    return `<a class="entry${n === current ? " on" : ""}" href="${esc(url("reports", { s: n }))}"${n === current ? ' aria-current="true"' : ""}>
      <small>${when(r.filed)} · ${v ? "Rated " + esc(v.rel + v.cred) : "Not rated yet"}</small><b>${esc(r.title)}</b></a>`;
  }).join("") || "<p>No matching records.</p>");
}
function exhibit() {
  const e = file.exhibit;
  if (current !== e.record) return "";
  const cells = e.rows.map(([label, value], i) => `<text x="18" y="${86 + i * 52}" font-size="14">${esc(label)}</text><text x="490" y="${86 + i * 52}" font-size="20" text-anchor="end">${esc(value)}</text>`).join("");
  return `<figure class="facsimile"><svg viewBox="0 0 510 183" role="img" aria-label="${esc(e.title + ". " + e.rows.map(r => r.join(" ")).join(". "))}">
    <rect x="1" y="1" width="508" height="181" rx="4" fill="#faf9f3" stroke="#a6adb0"/><path d="M18 56h474M18 106h474" stroke="#bcc4c6"/>
    <g font-family="system-ui,sans-serif" fill="#193245"><text x="18" y="24" font-size="12" font-weight="700">NORTH RIVER CENTER / TRAINING FACSIMILE</text>
    <text x="18" y="47" font-size="18" font-weight="700">${esc(e.title)}</text>${cells}<text x="18" y="168" font-size="11">Illustration drawn from the case records</text></g></svg>
    <figcaption><b>${esc(e.label)}.</b> ${esc(e.note)} Records: ${[...e.also, e.record].map(source).join(" · ")}</figcaption></figure>`;
}
function reader() {
  const r = records[current - 1], back = ancestors(records, current);
  return `<article class="original"><header><span class="k">${esc(r.type)} · fictional original</span><h3>${esc(r.title)}</h3><div>${esc(r.author)}</div>
      <div class="meta">Happened ${when(r.event)} · Filed ${when(r.filed)} · ${delay(r) ? span(delay(r)) + " later" : "same minute"}</div></header>
      <pre>${esc(r.body)}</pre>${r.index.length ? `<p class="index">File index, added by the records clerk: ${r.index.map(esc).join(" ")}</p>` : ""}
      <div class="row orig-actions">${button("document", "Download record")}</div></article>${exhibit()}
    <div class="row">${current > 1 ? link("reports", "Previous record", { s: current - 1 }, "btn") : ""}${current < total ? link("reports", "Next record", { s: current + 1 }, "btn") : ""}
      ${link("library", "Back to case packet", { file: id }, "btn")}</div>
    <details class="note"><summary>What this record can and can’t show</summary><p>${esc(r.supports)}</p><p>${esc(r.limit)}</p>
      <p>Earlier records behind it: ${back.map(source).join(" · ") || "none cited."}</p><p>Where its information came from: ${r.origins.map(esc).join(", ")}.</p></details>`;
}
function drawReports() {
  register();
  SafeHtml.set($("#reader"), reader());
  fill($("#cmp"), [[0, "Choose a second record"], ...records.map((r, i) => [i + 1, r.title]).filter(([n]) => n !== current)], other);
  const both = other ? separateOrigins(records, [current, other]) : null;
  const shared = both ? [...both].filter(([, from]) => from.length > 1).map(([o]) => o) : [];
  SafeHtml.set($("#comparison"), other ? card("Compare two records", `<div class="pair">${[current, other].map(n => `<div><h3>${esc(records[n - 1].title)}</h3><div class="exhibit">${esc(records[n - 1].body)}</div>${source(n)}</div>`).join("")}</div>
    <p><b>${shared.length ? "These two share an origin: " + esc(shared.join(", ")) + "." : "These two have separate origins."}</b> ${shared.length ? "Agreement between them is weaker than it looks." : "Do they support the same claim, or disagree?"}</p>`
    + link("analysis", "Write a finding citing both", { view: "findings", sources: current + "," + other }, "btn primary")) : "");
  const v = work.drafts[current] || work.reviews[current] || {};
  fill($("#rel"), [["", "Choose"], ...Object.entries(RELIABILITY).map(([k, t]) => [k, `${k}. ${t}`])], v.rel || "");
  fill($("#cred"), [["", "Choose"], ...Object.entries(CREDIBILITY).map(([k, t]) => [k, `${k}. ${t}`])], v.cred || "");
  $("#why").value = v.why || "";
  $("#code").textContent = v.rel && v.cred ? `Rating: ${v.rel}${v.cred}` : "";
}

// Analysis: link chart
function chartPanel() {
  return `<div class="grid"><div>${card("Chart controls", pick("node", "Inspect a name or a record", [...names.map(n => [n, n]), ...records.map((r, i) => ["S" + (i + 1), `Record ${i + 1}: ${r.title}`])], focus)
    + `<label class="check"><input type="checkbox" id="local"${local ? " checked" : ""}> Show only what it connects to</label>
      <div class="row">${button("zoom", "Zoom in", 1)}${button("zoom", "Zoom out", -1)}${button("fit", "Reset")}</div>
      <small>Boxes are records and circles are names. A solid line means the record’s own text names it. A dashed line means only the file index does. Drag with a mouse to move things.</small>`)}
    <div id="inspect"></div></div>${card("Link chart", '<div class="map-scroll" tabindex="0" role="region" aria-label="Link chart, scrolls sideways on small screens"><div id="plot"></div></div>')}</div>`;
}
function drawChart() {
  const boxes = records.map((_, i) => "S" + (i + 1)), all = [...names, ...boxes];
  if (!all.includes(focus)) focus = names[0];
  const isBox = k => boxes.includes(k) && !names.includes(k);
  const lines = linked.flatMap((list, i) => list.map(([name, how]) => ["S" + (i + 1), name, how]));
  const near = lines.filter(l => l[0] === focus || l[1] === focus).map(l => l[0] === focus ? l[1] : l[0]);
  const active = k => !local || k === focus || near.includes(k);
  const at = {};
  const ring = (keys, rx, ry, turn) => keys.forEach((k, i) => {
    const a = turn + i * 2 * Math.PI / keys.length;
    at[k] = moved[k] || [350 + rx * Math.cos(a), 232 + ry * Math.sin(a)];
  });
  ring(names, 150, 100, -1.57); ring(boxes, 296, 200, -1.35);
  let svg = "";
  for (const [a, b, how] of lines) if (active(a) && active(b)) {
    const on = a === focus || b === focus;
    svg += `<line x1="${at[a][0]}" y1="${at[a][1]}" x2="${at[b][0]}" y2="${at[b][1]}" stroke="${on ? "#996b22" : "#aebfca"}" stroke-width="${on ? 3 : 1.5}"${how === "index" ? ' stroke-dasharray="5 5"' : ""}/>`;
  }
  for (const k of all) if (active(k)) {
    const [x, y] = at[k], box = isBox(k), text = box ? "Record " + k.slice(1) : k;
    svg += `<g data-node="${esc(k)}"><title>${esc(box ? records[k.slice(1) - 1].title : k)}</title>` + (box
      ? `<rect x="${x - 40}" y="${y - 15}" width="80" height="30" rx="3" fill="${k === focus ? "#efcb88" : "white"}" stroke="#7b94a4"/>`
      : `<circle cx="${x}" cy="${y}" r="12" fill="${k === focus ? "#b37b21" : "#254962"}"/>`)
      + `<text x="${x}" y="${y + (box ? 5 : 29)}">${esc(text)}</text></g>`;
  }
  const view = [350 - 350 / zoom + pan[0], 232 - 232 / zoom + pan[1], 700 / zoom, 464 / zoom].join(" ");
  SafeHtml.set($("#plot"), `<svg id="svg" class="map" role="img" aria-label="${esc(focus)} connects to ${esc(near.join(", ") || "nothing")}" viewBox="${view}">${svg}</svg>`);
  $("#node").value = focus;
  if (isBox(focus)) {
    const n = Number(focus.slice(1));
    SafeHtml.set($("#inspect"), card(records[n - 1].title, `<p>${esc(records[n - 1].limit)}</p><p>Names: ${linked[n - 1].map(([name, how]) => esc(name) + (how === "index" ? " (index only)" : "")).join(", ")}</p>${source(n)}`));
  } else {
    SafeHtml.set($("#inspect"), card(focus, `<p>Named by ${plural(near.length, "record")}.</p>` + near.map(k => `<p>${source(Number(k.slice(1)))}</p>`).join("") + `<small>Being named in a record isn’t evidence of involvement.</small>`));
  }
}

// Analysis: timeline
function timelinePanel() {
  const start = Math.min(...records.map(r => minutes(r.event))), end = Math.max(...records.map(r => minutes(r.filed))), at = t => (t - start) / (end - start) * 100;
  const known = asOf ? onFile(records, asOf) : records.map((_, i) => i + 1);
  const rows = records.map((r, i) => [r, i + 1]).sort((a, b) => a[0][order].localeCompare(b[0][order]) || a[1] - b[1]);
  const times = [...new Set(records.map(r => r.filed))].sort();
  const missing = records.map((r, i) => [r, i + 1]).filter(([, n]) => !known.includes(n));
  return card("Timeline", `<div class="tools two">
      <div>${pick("clock", "Order by", [["event", "When it happened"], ["filed", "When it was filed"]], order)}</div>
      <div>${pick("asof", "Show the file as it stood at", [["", "Now, with every record"], ...times.map(t => [t, when(t)])], asOf)}</div></div>
    ${asOf ? `<p class="note"><b>At ${when(asOf)} the file held ${known.length} of ${total} records.</b> Not there yet: ${missing.map(([r]) => esc(r.title.charAt(0).toLowerCase() + r.title.slice(1))).join(", ") || "nothing"}.</p>` : ""}
    <p class="lag-key"><span class="dot"></span> happened <span class="sq"></span> filed. A long bar means the record arrived late.</p>
    <div class="lags">${rows.map(([r, n]) => `<div class="lag${known.includes(n) ? "" : " later"}"><div class="lag-name"><b>${source(n)}</b><small>${esc(r.author)}</small></div>
      <div class="lag-track" aria-hidden="true"><i style="left:${at(minutes(r.event))}%;width:${Math.max(at(minutes(r.filed)) - at(minutes(r.event)), .4)}%"></i><span class="dot" style="left:${at(minutes(r.event))}%"></span><span class="sq" style="left:${at(minutes(r.filed))}%"></span></div>
      <div class="lag-note"><span class="meta">${when(r.event)} → ${when(r.filed)} (${span(delay(r))})</span><p>${esc(r.supports)}</p></div></div>`).join("")}</div>`);
}

// Analysis: where the information came from
function originsPanel() {
  const map = separateOrigins(records, records.map((_, i) => i + 1));
  const groups = [...map].sort((a, b) => b[1].length - a[1].length);
  return `<div class="pair">${card("Separate origins", `<p>${total} records come from ${groups.length} origins. Records that share one can’t confirm each other on that point.</p>
      <table class="plain"><thead><tr><th scope="col">Origin</th><th scope="col">Records that carry it</th></tr></thead><tbody>${groups.map(([o, from]) => `<tr><th scope="row">${esc(o)}</th><td>${from.map(source).join("<br>")}</td></tr>`).join("")}</tbody></table>`)}
    ${card("Citation chain", `<p>Each record, and every earlier record behind it.</p>` + records.map((r, i) => {
      const direct = r.cites, back = ancestors(records, i + 1).filter(n => !direct.includes(n));
      return `<div class="item"><b>${source(i + 1)}</b><br>${direct.length ? "Uses " + direct.map(source).join(", ") : "Cites no earlier record."}${back.length ? `<br><small>And through them: ${back.map(n => esc(records[n - 1].title)).join(", ")}</small>` : ""}</div>`;
    }).join(""))}</div>`;
}

// Analysis: competing explanations
const MARKS = [["", "–"], ["C", "Fits"], ["N", "Says nothing"], ["I", "Conflicts"]];
function theoriesPanel() {
  const count = file.theories.length;
  return card("Test each explanation", `<p>Mark every record against every explanation. The one with the fewest conflicts is the strongest, not the one with the most support.</p>
    <div class="table-scroll" tabindex="0" role="region" aria-label="Explanation board, scrolls sideways on small screens"><table class="board"><thead><tr><th scope="col">Record</th>${file.theories.map((t, j) => `<th scope="col"><span class="k">Explanation ${j + 1}</span>${esc(t)}</th>`).join("")}</tr></thead>
    <tbody>${records.map((r, i) => {
      const row = work.marks[i + 1] || [], done = row.filter(Boolean).length === count;
      return `<tr${done && !isDiagnostic(row) ? ' class="flat"' : ""}><th scope="row">${source(i + 1)}</th>${file.theories.map((t, j) => `<td class="m-${row[j] || "none"}" data-label="${esc(t)}"><select data-mark="${i + 1},${j}" id="m${i + 1}-${j}" aria-label="${esc(r.title)}, explanation ${j + 1}">${MARKS.map(([v, t]) => option(v, t, row[j] || "")).join("")}</select></td>`).join("")}</tr>`;
    }).join("")}</tbody><tfoot id="totals"></tfoot></table></div><div id="reading" role="status"></div>`)
    + card("Your notes on each explanation", `<div class="thirds">${file.theories.map((t, j) => `<div>${field("h" + j, `Explanation ${j + 1}: ${t}`, work.theories[j])}</div>`).join("")}</div>`);
}
function readBoard() {
  const count = file.theories.length, rows = records.map((_, i) => work.marks[i + 1] || []);
  const filled = rows.flat().filter(Boolean).length, board = scoreBoard(rows, count);
  SafeHtml.set($("#totals"), `<tr><th scope="row">Conflicts</th>${board.totals.map((t, j) => `<td${filled === total * count && board.least.includes(j) ? ' class="best"' : ""}>${t}</td>`).join("")}</tr>`);
  if (filled < total * count) { SafeHtml.set($("#reading"), `<p><b>${filled} of ${total * count} marks made.</b> The reading appears when the board is full.</p>`); return; }
  const flat = rows.filter(r => !isDiagnostic(r)).length, key = pivotal(rows, count);
  SafeHtml.set($("#reading"), `<p><b>${board.least.length > 1 ? `Explanations ${board.least.map(j => j + 1).join(" and ")} are tied with ${plural(board.totals[board.least[0]], "conflict")} each. These records can’t separate them.` : `Explanation ${board.least[0] + 1} has the fewest conflicts.`}</b>
    ${flat ? `${plural(flat, "record")} ${flat === 1 ? "says" : "say"} the same thing about every explanation, so ${flat === 1 ? "it doesn’t" : "they don’t"} help you choose.` : ""}
    ${key.length ? `The reading would change without ${key.map(n => source(n)).join(" or ")}, so check ${key.length === 1 ? "that one" : "those"} hardest.` : "No single record decides it."}</p>`);
}

// Analysis: findings
function findingItem(f, i, edit) {
  const origins = separateOrigins(records, f.sources), notes = checkFinding(f, records);
  return `<article class="item"><span class="k">${f.kind === "fact" ? "Fact from the records" : esc(f.likelihood || "Judgment")}</span><b>${esc(f.text)}</b>
    <p><small>${esc(f.conf)} confidence · ${plural(f.sources.length, "record")} · ${plural(origins.size, "separate origin")}</small></p>
    <p>Can’t show: ${esc(f.limit)}</p><p>${f.sources.map(source).join(" · ")}</p>${edit && notes.length ? `<ul class="flags">${notes.map(n => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}
    ${edit ? `<div class="row">${button("edit", "Edit", i)}${button("remove", "Remove", i)}</div>` : ""}</article>`;
}
const findingList = edit => work.findings.map((f, i) => findingItem(f, i, edit)).join("") || "<p>No findings saved yet.</p>";
function findingsPanel() {
  const d = work.draft || {}, chosen = d.sources || [];
  return `<div class="pair">${card(d.at === undefined ? "Write a finding" : "Edit finding", `<form id="finding">
      ${pick("kind", "This is", [["fact", "A fact the records show"], ["judgment", "A judgment I am making"]], d.kind || "judgment")}
      ${field("judgment", "Finding, in one sentence", d.text)}
      <div id="likely">${pick("likelihood", "How likely is it?", [["", "Choose"], ...Object.entries(LIKELIHOOD).map(([k, [a, b]]) => [k, `${k[0].toUpperCase()}${k.slice(1)} (${a} to ${b}%)`])], d.likelihood || "")}</div>
      ${pick("confidence", "Confidence in the sources behind it", [["Low", "Low"], ["Moderate", "Moderate"], ["High", "High"]], d.conf || "Low")}
      <fieldset><legend>Records that support it</legend>${records.map((r, i) => `<label class="check"><input type="checkbox" name="src" value="${i + 1}"${chosen.includes(i + 1) ? " checked" : ""}> ${esc(r.title)}</label>`).join("")}</fieldset>
      ${field("limit", "What can’t these records show?", d.limit)}<div class="row"><button class="primary">Save finding</button></div>
      <small>Likelihood is how probable the statement is. Confidence is how good the sources are. ICD 203 keeps the two apart.</small></form>`)}
    ${card("Saved findings", findingList(true) + `<div class="row">${link("brief", "Open the brief", {}, "btn")}</div>`)}</div>`;
}
const readForm = () => ({ ...(work.draft?.at === undefined ? {} : { at: work.draft.at }), kind: $("#kind").value, text: $("#judgment").value.trim(), likelihood: $("#kind").value === "fact" ? "" : $("#likelihood").value,
  conf: $("#confidence").value, limit: $("#limit").value.trim(), sources: [...document.querySelectorAll('[name="src"]:checked')].map(e => Number(e.value)) });
const syncForm = () => { if ($("#kind")) $("#likely").hidden = $("#kind").value === "fact"; };

function drawAnalysis() {
  const panel = { links: chartPanel, timeline: timelinePanel, origins: originsPanel, theories: theoriesPanel, findings: findingsPanel }[tool];
  if (typeof panel !== "function") return;
  SafeHtml.set($("#analysisTool"), panel());
  for (const a of document.querySelectorAll("[data-view]")) {
    a.href = url("analysis", { view: a.dataset.view });
    a.classList.toggle("on", a.dataset.view === tool);
    a.toggleAttribute("aria-current", a.dataset.view === tool);
    if (a.dataset.view === tool) a.setAttribute("aria-current", "page");
  }
  if (tool === "links") drawChart();
  if (tool === "theories") readBoard();
  if (tool === "findings") syncForm();
}

// Brief
function output() {
  const line = f => `${f.text}\n${f.kind === "fact" ? "Fact from the records." : "Judgment: " + f.likelihood + "."} ${f.conf} confidence.\nCan’t show: ${f.limit}\nRecords: ${f.sources.map(n => { const v = work.reviews[n]; return `${records[n - 1].title}, filed ${when(records[n - 1].filed)}${v ? " (" + v.rel + v.cred + ")" : ""}`; }).join("; ")}`;
  return ["TRAINING BRIEF. FICTIONAL RECORDS.", file.name, `To: ${file.recipient}\nInformation as of ${when(records.map(r => r.filed).sort().at(-1))} 2026`,
    ...Object.entries(BRIEF_PARTS).map(([k, t]) => t.toUpperCase() + "\n" + (work.brief[k] || "[Not entered]")),
    "FINDINGS", ...work.findings.map((f, i) => `${i + 1}. ${line(f)}`),
    "Ratings use the Admiralty system: A to F for the source, 1 to 6 for the information. Likelihood terms follow ICD 203."].join("\n\n");
}
function drawBrief() {
  $("#forWhom").textContent = "For " + file.recipient;
  $("#deliver").textContent = file.deliver;
  for (const k of Object.keys(BRIEF_PARTS)) $("#" + k).value = work.brief[k] || "";
  SafeHtml.set($("#findings"), findingList(false));
  SafeHtml.set($("#addFinding"), link("analysis", "Add or edit findings", { view: "findings" }, "btn"));
  const w = WORKED[id];
  SafeHtml.set($("#debrief"), `<p><b>${esc(w.brief.bottom)}</b></p><p>${esc(w.brief.alternative)}</p><p>Still open: ${esc(w.brief.gap)}</p><p>${esc(w.brief.next)}</p>`);
  SafeHtml.set($("#example"), exampleBar());
}

function download(name, text, type = "text/plain") {
  const a = document.createElement("a"), u = URL.createObjectURL(new Blob([text], { type: type + ";charset=utf-8" }));
  a.href = u; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 1500);
}
// Text boxes grow to show everything in them.
function fit() {
  for (const t of document.querySelectorAll("textarea")) { t.style.height = "auto"; t.style.height = Math.max(78, t.scrollHeight + 2) + "px"; }
}
const render = () => {
  ({ index: drawDesk, cases: drawCases, library: drawLibrary, reports: drawReports, analysis: drawAnalysis, brief: drawBrief })[page]();
  fit();
};

// Events. One listener of each kind for the whole workspace.
const space = $("#workspace");
space.addEventListener("input", ({ target: e }) => {
  const k = e.id;
  if (e.tagName === "TEXTAREA") { e.style.height = "auto"; e.style.height = Math.max(78, e.scrollHeight + 2) + "px"; }
  if (k === "libSearch") { shelfText = e.value; return shelf(); }
  if (k === "search") { regText = e.value; return register(); }
  if (k === "notes") work.notes = e.value;
  else if (Object.hasOwn(BRIEF_PARTS, k)) { work.brief[k] = e.value; $("#checkResult").textContent = ""; }
  else if (/^h\d$/.test(k)) work.theories[k.slice(1)] = e.value;
  else if (e.closest("#review")) {
    work.drafts[current] = { rel: $("#rel").value, cred: $("#cred").value, why: $("#why").value };
    $("#code").textContent = $("#rel").value && $("#cred").value ? `Rating: ${$("#rel").value}${$("#cred").value}` : "";
  } else if (e.closest("#finding")) { syncForm(); work.draft = readForm(); }
  else return;
  save();
});
space.addEventListener("change", ({ target: e }) => {
  if (e.dataset.mark) {
    const [n, j] = e.dataset.mark.split(",").map(Number);
    (work.marks[n] ??= Array(file.theories.length).fill(""))[j] = e.value;
    e.closest("td").className = "m-" + (e.value || "none");
    save(); return readBoard();
  }
  const redraw = key => { render(); $("#" + key)?.focus(); };
  switch (e.id) {
    case "libFile": shelfCase = e.value; return shelf();
    case "libKind": shelfType = e.value; return shelf();
    case "filter": regStatus = e.value; return register();
    case "cmp": other = Number(e.value); return redraw("cmp");
    case "clock": order = e.value; return redraw("clock");
    case "asof": asOf = e.value; return redraw("asof");
    case "node": focus = e.value; return drawChart();
    case "local": local = e.checked; return drawChart();
  }
});
space.addEventListener("submit", e => {
  e.preventDefault();
  if (e.target.id === "review") {
    const r = { rel: $("#rel").value, cred: $("#cred").value, why: $("#why").value.trim() };
    if (!r.rel || !r.cred || !r.why) return tell("Choose both ratings and explain them.");
    work.reviews[current] = r; delete work.drafts[current];
    save(`Rated ${records[current - 1].title}: ${r.rel}${r.cred}`);
  } else if (e.target.id === "finding") {
    const { at, ...f } = readForm();
    if (!f.text || !f.limit || !f.sources.length) return tell("Add the finding, a limit and at least one record.");
    if (f.kind === "judgment" && !f.likelihood) return tell("Choose how likely the judgment is.");
    if (at !== undefined && work.findings[at]) work.findings[at] = f; else work.findings.push(f);
    work.draft = null;
    save("Saved a cited finding");
  }
  render();
});
space.addEventListener("click", e => {
  const node = e.target.closest("[data-node]");
  if (node) { focus = node.dataset.node; return drawChart(); }
  const b = e.target.closest("button"); if (!b) return;
  if (b.id === "clearShelf") { shelfCase = "all"; shelfType = "all"; shelfText = ""; drawLibrary(); return $("#libSearch").focus(); }
  if (b.id === "packet") return download(shelfCase + "-packet.txt", CASE_FILES[shelfCase].records.map((_, i) => plain(shelfCase, i + 1)).join("\n\n--------------------\n\n"));
  if (b.id === "check") {
    const notes = checkBrief(work, file);
    SafeHtml.set($("#checkResult"), notes.length ? `<p><b>${plural(notes.length, "thing")} to look at.</b> You can still export a draft.</p><ul class="flags">${notes.map(n => `<li>${esc(n)}</li>`).join("")}</ul>`
      : "<p><b>Nothing missing.</b> This checks structure and sourcing. It can’t check your reasoning, so reopen the citations before you send it.</p>");
    return;
  }
  const v = b.dataset.v;
  switch (b.dataset.do) {
    case "document": return download(`${id}-record-${current}.txt`, plain(id, current));
    case "step": tour = Math.max(0, Math.min(5, tour + Number(v))); return showStep();
    case "zoom": zoom = Math.max(.75, Math.min(3, zoom + Number(v) * .25)); return drawChart();
    case "fit": for (const k of Object.keys(moved)) delete moved[k]; pan = [0, 0]; zoom = 1; local = false; $("#local").checked = false; return drawChart();
    case "edit": work.draft = { ...structuredClone(work.findings[v]), at: Number(v) }; save(); render(); return $("#judgment").focus();
    case "remove": work.findings.splice(Number(v), 1); work.draft = null; save("Removed a finding"); return render();
    case "example": case "clear":
      if (hasWork() && b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "This replaces your work. Click again to confirm"; return; }
      if (b.dataset.do === "example") loadExample(); else { work = { ...blank(), log: work.log }; save("Cleared this case"); }
      return render();
    case "checklog": case "tamper": {
      const log = structuredClone(work.log);
      const at = Math.floor(log.length / 2);
      if (b.dataset.do === "tamper") log[at].text += " (changed)";
      const found = checkLog(log);
      $("#log-result").textContent = found.ok ? `All ${found.lines} lines are intact. Last seal ${found.seal.slice(0, 12)}.`
        : `Problem found at line ${found.line}: ${found.why}.${b.dataset.do === "tamper" ? " This was a test on a copy. Your log was not touched." : ""}`;
      return;
    }
    case "print": $("#paper").textContent = output(); return window.print();
    case "export": return download(id + "-brief.txt", output());
    case "json": return download(id + "-work.json", JSON.stringify({ case: file.name, reviews: work.reviews, marks: work.marks, findings: work.findings, brief: work.brief, log: work.log }, null, 2), "application/json");
  }
});

// Mouse control for the link chart. Touch taps select, and the chart scrolls sideways.
const point = e => { const m = $("#svg")?.getScreenCTM(); return m ? new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()) : null; };
space.addEventListener("pointerdown", e => {
  if (e.button === 0 && e.pointerType === "mouse" && e.target.closest("#svg")) drag = { start: point(e), id: e.target.closest("[data-node]")?.dataset.node, x: e.clientX, y: e.clientY };
});
space.addEventListener("pointermove", e => {
  if (!drag?.start || (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4)) return;
  if (!drag.moved) { drag.moved = true; space.setPointerCapture(e.pointerId); }
  const v = point(e); if (!v) return;
  if (drag.id) moved[drag.id] = [v.x, v.y]; else pan = [pan[0] + drag.start.x - v.x, pan[1] + drag.start.y - v.y];
  drawChart();
});
for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) space.addEventListener(type, () => { drag = null; });

addEventListener("resize", fit);
addEventListener("beforeprint", () => { $("#paper").textContent = page === "brief" ? output() : space.innerText; });

shell();
if (page === "analysis" && tool === "findings" && query.has("sources")) {
  const add = query.get("sources").split(",").map(Number).filter(valid);
  work.draft = { ...(work.draft || {}), sources: [...new Set([...(work.draft?.sources || []), ...add])] };
  save();
  history.replaceState(null, "", url("analysis", { view: "findings" }));
}
render();
