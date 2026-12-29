// Sign-in Log Triage: two alert rules run over one week of fictional sign-ins.
const signins = readCsv(SIGNIN_CSV).map((row) => ({ ...row, at: Date.parse(row.time.replace(" ", "T") + "Z") }));
const failures = signins.filter((row) => row.result === "Wrong password");
const MINUTE = 60000;
const rules = { perAccount: 10, perSource: 5 };
let selectedAlert = "source:203.0.113.44";

const CALLS = {
  "account:j.pike": ["Close", "All 12 failures came from his usual home address. He then got in and passed MFA. This looks like a forgotten new password."],
  "account:svc-backup": ["Fix, not an attack", "The same failures repeat at 2:30 every morning from the backup server. The stored password has probably expired."],
  "source:203.0.113.44": ["Escalate", "One new address tried 19 accounts once each. One of them, n.grady, let it in without MFA."]
};

function groupBy(rows, key) {
  const groups = new Map();
  rows.forEach((row) => {
    if (!groups.has(row[key])) groups.set(row[key], []);
    groups.get(row[key]).push(row);
  });
  return groups;
}

// Largest number of failures on one account inside any 15 minutes.
function accountAlerts() {
  return [...groupBy(failures, "account")].map(([account, rows]) => {
    const count = Math.max(...rows.map((a) => rows.filter((b) => b.at >= a.at && b.at <= a.at + 15 * MINUTE).length));
    return { id: `account:${account}`, rule: "One account", name: account, count, unit: "failures in 15 min" };
  }).filter((alert) => alert.count >= rules.perAccount);
}

// Largest number of different accounts failing from one address inside any 60 minutes.
function sourceAlerts() {
  return [...groupBy(failures, "source_ip")].map(([ip, rows]) => {
    const count = Math.max(...rows.map((a) =>
      new Set(rows.filter((b) => b.at >= a.at && b.at <= a.at + 60 * MINUTE).map((b) => b.account)).size));
    return { id: `source:${ip}`, rule: "One address", name: ip, count, unit: "accounts in 60 min" };
  }).filter((alert) => alert.count >= rules.perSource);
}

function clock(at) { return new Date(at).toISOString().slice(11, 16); }
function day(at) { return new Date(at).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }); }

function eventsFor(id) {
  const [kind, name] = [id.slice(0, id.indexOf(":")), id.slice(id.indexOf(":") + 1)];
  let rows = signins.filter((row) => (kind === "account" ? row.account : row.source_ip) === name);
  const firstFailure = rows.find((row) => row.result === "Wrong password" &&
    rows.filter((other) => other.result === "Wrong password" && other.at >= row.at && other.at <= row.at + 60 * MINUTE).length >= 3);
  if (firstFailure) rows = rows.filter((row) => row.at >= firstFailure.at - 5 * MINUTE && row.at <= firstFailure.at + 70 * MINUTE);
  return rows;
}

function drawEvents() {
  const rows = eventsFor(selectedAlert);
  const name = selectedAlert.slice(selectedAlert.indexOf(":") + 1);
  byId("event-title").textContent = `Up close: ${name}`;
  byId("event-note").textContent = `${day(rows[0].at)}, ${clock(rows[0].at)} to ${clock(rows[rows.length - 1].at)}. Each row is an account.`;
  const accounts = [...new Set(rows.map((row) => row.account))];
  const box = byId("event-chart");
  const width = Math.max(300, box.clientWidth);
  const rowHeight = 21;
  const m = { top: 10, right: 16, bottom: 30, left: 86 };
  const height = m.top + m.bottom + Math.max(3, accounts.length) * rowHeight;
  const start = rows[0].at;
  const span = Math.max(10 * MINUTE, rows[rows.length - 1].at - start);
  const x = (at) => m.left + 8 + ((at - start) / span) * (width - m.left - m.right - 16);
  const y = (i) => m.top + (i + 0.5) * rowHeight;
  const chart = svgNode("svg", { viewBox: `0 0 ${width} ${height}`, width, height, role: "img",
    "aria-label": `${rows.length} sign-ins across ${accounts.length} accounts. The table below lists each one.` });
  accounts.forEach((account, i) => {
    chart.append(svgNode("line", { x1: m.left, x2: width - m.right, y1: y(i), y2: y(i), class: "grid" }));
    chart.append(svgNode("text", { x: m.left - 8, y: y(i) + 4, "text-anchor": "end", class: "chart-label" }, account));
  });
  for (let k = 0; k <= 4; k += 1) {
    const at = start + (span * k) / 4;
    chart.append(svgNode("text", { x: x(at), y: height - 8, "text-anchor": k === 0 ? "start" : k === 4 ? "end" : "middle", class: "chart-axis" }, clock(at)));
  }
  rows.forEach((row) => {
    const cx = x(row.at);
    const cy = y(accounts.indexOf(row.account));
    const good = row.result === "Success";
    chart.append(good
      ? svgNode("rect", { x: cx - 6, y: cy - 6, width: 12, height: 12, class: "signin-ok" })
      : svgNode("circle", { cx, cy, r: 4.5, class: "signin-bad" }));
    const hit = svgNode("circle", { cx, cy, r: 10, class: "hit" });
    addTip(hit, [row.account, `${clock(row.at)}, ${row.result}`, row.source_ip, good ? `MFA: ${row.mfa}` : row.app]);
    chart.append(hit);
  });
  box.replaceChildren(chart);
  byId("event-rows").replaceChildren(...rows.map((row) => {
    const tr = document.createElement("tr");
    [row.time.slice(5, 19), row.account, row.source_ip, row.app, row.result, row.mfa || "–"].forEach((value) => tr.append(make("td", value)));
    return tr;
  }));
}

function drawAlerts() {
  const account = accountAlerts();
  const source = sourceAlerts();
  const alerts = [...account, ...source];
  byId("stat-account").textContent = account.length;
  byId("stat-source").textContent = source.length;
  byId("per-account-value").textContent = rules.perAccount;
  byId("per-source-value").textContent = rules.perSource;
  if (alerts.length && !alerts.some((alert) => alert.id === selectedAlert)) selectedAlert = alerts[0].id;
  byId("alert-rows").replaceChildren(...alerts.map((alert) => {
    const tr = document.createElement("tr");
    if (alert.id === selectedAlert) tr.className = "is-selected";
    const head = make("th");
    head.scope = "row";
    const button = make("button", alert.name);
    button.type = "button";
    button.dataset.alert = alert.id;
    button.setAttribute("aria-pressed", String(alert.id === selectedAlert));
    button.addEventListener("click", () => {
      selectedAlert = alert.id;
      drawAlerts();
      document.querySelector(`[data-alert="${alert.id}"]`).focus();
    });
    head.append(button, make("small", alert.rule));
    const [call, why] = CALLS[alert.id] || ["Close", "A few people mistyped their password from the office network in the same hour, then signed in."];
    const result = make("td");
    result.append(make("span", call, call === "Escalate" ? "flag" : "quiet"));
    tr.append(head, make("td", `${alert.count} ${alert.unit}`), result, make("td", why));
    return tr;
  }));
  byId("no-alerts").hidden = alerts.length > 0;
  byId("event-panel").hidden = alerts.length === 0;
  const caught = source.some((alert) => alert.id === "source:203.0.113.44");
  byId("caught").textContent = caught
    ? "The attack is caught, and only by the address rule."
    : "The attack is missed at these settings.";
  hideChartTip();
  if (alerts.length) drawEvents();
}

// Try every threshold at once: how many alerts, and is the attacker among them?
function drawSweep() {
  const saved = { ...rules };
  const row = (label, values) => { const tr = document.createElement("tr"); const th = make("th", label); th.scope = "row"; tr.append(th, ...values); return tr; };
  const cell = (text, hot) => make("td", text, hot ? "is-hit" : "");
  const build = (key, find, levels, id) => {
    const results = levels.map((n) => { rules[key] = n; const alerts = find(); return { n, alerts: alerts.length, hit: alerts.some((a) => a.id === "source:203.0.113.44") }; });
    byId(id).replaceChildren(row("Threshold", results.map((r) => cell(r.n))), row("Alerts", results.map((r) => cell(r.alerts))),
      row("Attacker found", results.map((r) => cell(r.hit ? "Yes" : "No", r.hit))),
      row("Precision", results.map((r) => cell(r.alerts ? `${Math.round((r.hit / r.alerts) * 100)}%` : "–", r.hit && r.alerts === 1))));
  };
  drawWarning();
  build("perAccount", accountAlerts, [2, 3, 4, 5, 8, 10, 12, 13], "sweep-account");
  build("perSource", sourceAlerts, [2, 3, 4, 5, 8, 12, 18, 19], "sweep-source");
  Object.assign(rules, saved);
}
// When would the address rule have gone off, and how long before the password worked?
function drawWarning() {
  const attacker = signins.filter((s) => s.source_ip === "203.0.113.44");
  const broke = attacker.find((s) => s.result === "Success");
  const seconds = (text) => Date.parse(`${text.replace(" ", "T")}Z`) / 1000;
  const accounts = [];
  const firstAlert = {};
  attacker.filter((s) => s.result === "Wrong password").forEach((s) => {
    if (!accounts.includes(s.account)) accounts.push(s.account);
    if (!firstAlert[accounts.length]) firstAlert[accounts.length] = s.time;
  });
  byId("warning-rows").replaceChildren(...[2, 3, 5, 8, 12, 15, 18].map((n) => {
    const early = seconds(broke.time) - seconds(firstAlert[n]);
    const size = Math.abs(early);
    const tr = make("tr");
    const th = make("th", `${n} accounts`); th.scope = "row";
    const gap = `${Math.floor(size / 60)}m ${String(size % 60).padStart(2, "0")}s`;
    tr.append(th, make("td", firstAlert[n].slice(11)), make("td", early > 0 ? `${gap} before` : `${gap} after`, early > 0 ? "is-hit" : ""));
    return tr;
  }));
}
drawSweep();

// Replay the attack at other speeds and from more addresses.
function drawGrids() {
  const results = SpraySim.grid(signins);
  [["address", "grid-address"], ["unfamiliar", "grid-unfamiliar"]].forEach(([rule, id]) => {
    byId(id).replaceChildren(...results.map((cells, i) => {
      const tr = make("tr");
      const count = SpraySim.ADDRESSES[i];
      const th = make("th", `${count} ${count === 1 ? "address" : "addresses"}`); th.scope = "row";
      tr.append(th, ...cells.map((c) => make("td", c[rule] ? "Caught" : "Missed", c[rule] ? "is-hit" : "")));
      return tr;
    }));
  });
  byId("grid-account").textContent = results.flat().filter((c) => c.account).length;
}
drawGrids();

byId("stat-events").textContent = signins.length;
byId("stat-failures").textContent = failures.length;
byId("per-account").addEventListener("input", (e) => { rules.perAccount = Number(e.target.value); drawAlerts(); });
byId("per-source").addEventListener("input", (e) => { rules.perSource = Number(e.target.value); drawAlerts(); });
byId("reset").addEventListener("click", () => {
  rules.perAccount = 10; rules.perSource = 5; selectedAlert = "source:203.0.113.44";
  byId("per-account").value = 10; byId("per-source").value = 5;
  drawAlerts();
});
onWidthChange(drawAlerts);
drawAlerts();
