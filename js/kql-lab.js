// Detection Lab: the page around js/kql.js, js/detections.js and js/soc-data.js.
const { RULES, HUNTS, check } = Detections;
const editor = byId("editor");
let activeRule = RULES[0];
const ROW_LIMIT = 200;
let logs = SOC_TABLES; // the original week, or one with a changed attack

function showTable(table) {
  const head = make("tr");
  table.columns.forEach((c) => { const th = make("th", c); th.scope = "col"; head.append(th); });
  byId("result-head").replaceChildren(head);
  byId("result-rows").replaceChildren(...table.rows.slice(0, ROW_LIMIT).map((row) => {
    const tr = make("tr");
    table.columns.forEach((c) => tr.append(make("td", Kql.format(row[c]))));
    return tr;
  }));
}

function runEditor() {
  const status = byId("run-status");
  status.className = "run-status";
  try {
    const started = performance.now();
    const table = Kql.execute(editor.value, logs);
    const ms = performance.now() - started;
    showTable(table);
    status.textContent = `${table.rows.length} ${table.rows.length === 1 ? "row" : "rows"} in ${ms.toFixed(1)} ms${table.rows.length > ROW_LIMIT ? `, first ${ROW_LIMIT} shown` : ""}`;
  } catch (error) {
    byId("result-head").replaceChildren();
    byId("result-rows").replaceChildren();
    status.className = "run-status is-error";
    let where = "";
    if (error.at !== undefined) {
      const before = editor.value.slice(0, error.at).split("\n");
      where = `Line ${before.length}, column ${before[before.length - 1].length + 1}: `;
    }
    status.textContent = where + error.message;
  }
}

function pickRule(rule) {
  activeRule = rule;
  editor.value = rule.query;
  editor.rows = Math.max(8, rule.query.split("\n").length + 1);
  byId("rule-why").textContent = rule.why;
  document.querySelectorAll("[data-rule]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.rule === rule.id)));
  runEditor();
}

function runTests() {
  let passed = 0;
  byId("test-rows").replaceChildren(...RULES.map((rule) => {
    const result = check(rule, Kql.execute(rule.query, SOC_TABLES));
    if (result.pass) passed += 1;
    const tr = make("tr");
    const th = make("th"); th.scope = "row";
    const button = make("button", rule.name); button.type = "button";
    button.addEventListener("click", () => { pickRule(rule); byId("editor-panel").scrollIntoView(); });
    th.append(button);
    const technique = make("td");
    if (rule.technique) {
      const a = make("a", rule.technique, "inline-link");
      a.href = `https://attack.mitre.org/techniques/${rule.technique.replace(".", "/")}/`;
      a.target = "_blank"; a.rel = "noopener";
      technique.append(a);
    } else technique.textContent = "–";
    const last = make("td"); last.append(make("span", result.pass ? "Pass" : "Fail", result.pass ? "flag" : "quiet"));
    tr.append(th, technique, make("td", rule.tactic), make("td", result.found.join(", ") || "nothing"), make("td", result.extra), make("td", result.missed), last);
    return tr;
  }));
  byId("stat-pass").textContent = `${passed} of ${RULES.length}`;
}

[["rule-buttons", RULES], ["hunt-buttons", HUNTS]].forEach(([box, list]) => byId(box).replaceChildren(...list.map((rule) => {
  const b = make("button", rule.name, "filter-chip");
  b.type = "button"; b.dataset.rule = rule.id;
  b.addEventListener("click", () => pickRule(rule));
  return b;
})));
byId("schema").replaceChildren(...Object.entries(SOC_TABLES).map(([name, rows]) => {
  const li = make("li");
  const b = make("button", name); b.type = "button";
  b.addEventListener("click", () => { editor.value = `${name}\n| take 20`; byId("rule-why").textContent = "First 20 rows of the table."; document.querySelectorAll("[data-rule]").forEach((x) => x.setAttribute("aria-pressed", "false")); runEditor(); });
  li.append(b, make("small", `${rows.length} rows`), make("span", Object.keys(rows[0]).join(", ")));
  return li;
}));
byId("stat-rows").textContent = Object.values(SOC_TABLES).reduce((s, r) => s + r.length, 0).toLocaleString("en-US");
byId("stat-rules").textContent = RULES.length;
byId("run").addEventListener("click", runEditor);
byId("restore").addEventListener("click", () => pickRule(activeRule));
editor.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); runEditor(); } });
// Changed attacks: what got past the first rules, and what still gets past these.
function useLogs(next, label) {
  logs = next;
  byId("log-name").textContent = label;
  byId("log-reset").hidden = next === SOC_TABLES;
}
function drawVariations() {
  const { VARIATIONS } = Variations;
  const results = VARIATIONS.map((v) => ({ v, ...Variations.test(Kql, RULES, SOC_TABLES, v) }));
  byId("variation-rows").replaceChildren(...results.map(({ v, first, now, tables }) => {
    const tr = make("tr");
    const th = make("th"); th.scope = "row";
    const button = make("button", v.change, "link-button");
    button.type = "button";
    button.addEventListener("click", () => {
      useLogs(tables, `Changed attack: ${v.change}`);
      pickRule(RULES.find((r) => r.id === v.rules[v.rules.length - 1]));
      byId("editor-panel").scrollIntoView();
    });
    th.append(button, make("small", v.step, "step-name"));
    const cell = (caught) => { const td = make("td"); td.append(make("span", caught ? "Caught" : "Missed", caught ? "flag" : "quiet")); return td; };
    tr.append(th, cell(first), cell(now), make("td", v.note));
    return tr;
  }));
  byId("variation-count").textContent = `The first versions caught ${results.filter((r) => r.first).length} of ${results.length}. These catch ${results.filter((r) => r.now).length}.`;
}
byId("log-reset").addEventListener("click", () => { useLogs(SOC_TABLES, "Original week"); runEditor(); });
pickRule(RULES[0]);
runTests();
drawVariations();
