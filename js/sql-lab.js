// Jail Records in SQL: runs real SQLite in the browser on a fictional database.
const cases = SqlCases.CASES;
let engine = null;
let fileBytes = null;
let db = null;
let current = cases[0];

function openDatabase() {
  if (db) db.close();
  // SQLite writes to the bytes it is given, so each question gets its own copy.
  db = new engine.Database(fileBytes.slice());
}

function resultTable(set) {
  const scroll = make("div", null, "table-scroll");
  scroll.tabIndex = 0;
  scroll.setAttribute("role", "region");
  scroll.setAttribute("aria-label", "Query result, scrollable table");
  const table = make("table", null, "data-table");
  const head = make("tr");
  set.columns.forEach((name) => { const th = make("th", name); th.scope = "col"; head.append(th); });
  const thead = make("thead"); thead.append(head);
  const body = make("tbody");
  set.values.slice(0, 200).forEach((row) => {
    const tr = make("tr");
    row.forEach((value) => tr.append(value === null ? make("td", "null", "quiet") : make("td", String(value))));
    body.append(tr);
  });
  table.append(thead, body);
  scroll.append(table);
  return scroll;
}

function run() {
  const status = byId("run-status");
  status.classList.remove("is-error");
  byId("check").textContent = "";
  const began = performance.now();
  try {
    const sets = db.exec(byId("editor").value);
    const ms = performance.now() - began;
    const rows = sets.reduce((sum, set) => sum + set.values.length, 0);
    status.textContent = sets.length ? `${rows.toLocaleString("en-US")} ${rows === 1 ? "row" : "rows"} in ${ms.toFixed(1)} ms${rows > 200 ? ", first 200 shown" : ""}` : "Done. That statement returns no rows.";
    byId("results").replaceChildren(...sets.map(resultTable));
    if (byId("editor").value.trim() === current.sql.trim()) {
      const good = SqlCases.matches(current.expect, sets);
      byId("check").textContent = good ? "Matches the known answer" : "Does not match the known answer";
      byId("check").className = good ? "flag" : "quiet";
      byId("answer").textContent = current.note;
    } else {
      byId("answer").textContent = "";
    }
  } catch (error) {
    status.textContent = `SQLite says: ${error.message}`;
    status.classList.add("is-error");
    byId("results").replaceChildren();
    byId("answer").textContent = "";
  }
}

function choose(next) {
  current = next;
  document.querySelectorAll("[data-case]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.case === next.id)));
  byId("ask").textContent = next.ask;
  byId("skill").textContent = next.skill;
  byId("editor").value = next.sql;
  byId("editor").rows = Math.min(30, Math.max(9, next.sql.split("\n").length + 1));
  openDatabase();
  run();
}

function drawSchema() {
  const [set] = db.exec("SELECT name, type FROM sqlite_schema WHERE type IN ('table','view') ORDER BY type, name");
  byId("schema").replaceChildren(...set.values.map(([name, type]) => {
    const columns = db.exec(`SELECT name FROM pragma_table_info('${name}')`)[0].values.flat();
    const count = db.exec(`SELECT COUNT(*) FROM ${name}`)[0].values[0][0];
    const li = make("li");
    const button = make("button", name);
    button.type = "button";
    button.addEventListener("click", () => { byId("editor").value = `SELECT * FROM ${name} LIMIT 20;`; run(); });
    li.append(button, make("small", `${count} rows${type === "view" ? ", view" : ""}`), make("span", columns.join(", ")));
    return li;
  }));
}

byId("cases").replaceChildren(...cases.map((c, i) => {
  const button = make("button", `${i + 1}. ${c.title}`, "filter-chip");
  button.type = "button";
  button.dataset.case = c.id;
  button.addEventListener("click", () => { if (db) choose(c); });
  return button;
}));
byId("run").addEventListener("click", run);
byId("undo").addEventListener("click", () => choose(current));
byId("editor").addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); if (db) run(); } });

Promise.all([initSqlJs({ locateFile: (name) => `vendor/sqljs/${name}` }), fetch("data/jail.sqlite").then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })])
  .then(([sql, bytes]) => {
    engine = sql;
    fileBytes = new Uint8Array(bytes);
    openDatabase();
    byId("run").disabled = false;
    drawSchema();
    choose(cases[0]);
    const passed = cases.filter((c) => { openDatabase(); return SqlCases.matches(c.expect, db.exec(c.sql)); }).length;
    openDatabase();
    byId("stat-pass").textContent = `${passed} of ${cases.length}`;
  })
  .catch(() => { byId("run-status").textContent = "The database did not load. Try reloading the page."; byId("run-status").classList.add("is-error"); });
