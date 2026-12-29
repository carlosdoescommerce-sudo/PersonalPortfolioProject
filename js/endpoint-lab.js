// Endpoint Lab: one PC's process tree, the decoded command, stacking and Sigma rules.
const KINDS = { 1: "Process started", 11: "File written", 22: "DNS lookup", 4698: "Scheduled task created" };
const EXPECTED = { "double-extension-shortcut": ["RR-WS34", "RR-WS45"], "hidden-encoded-powershell": ["RR-WS34"], "task-from-user-folder": ["RR-WS34"], "task-registered-user-script": ["RR-WS34"], "powershell-dns-outside": ["RR-WS34"] };
const lab = { host: "RR-WS34", by: "guid", guid: null, rule: SIGMA_RULES[0].name };
let events = [];

const suspicious = (e) => /Hidden|RedRiver/.test(e.command || "") || /\.lnk$/.test(e.target || "");
const clock = (e) => e.time.slice(11, 19);

function drawTree() {
  const draw = (node) => {
    const li = make("li");
    const button = make("button", null, `process${suspicious(node.event) ? " is-suspect" : ""}`);
    button.type = "button";
    button.setAttribute("aria-pressed", String(node.event.guid === lab.guid));
    button.append(make("span", clock(node.event)), make("strong", Endpoint.baseName(node.event.image)), make("small", `PID ${node.event.pid}${node.related.length ? `, ${node.related.length} more ${node.related.length === 1 ? "event" : "events"}` : ""}`));
    button.addEventListener("click", () => { lab.guid = node.event.guid; drawTree(); drawDetails(); });
    li.append(button);
    if (node.children.length) { const ul = make("ul"); ul.append(...node.children.map(draw)); li.append(ul); }
    return li;
  };
  byId("tree").replaceChildren(...Endpoint.tree(events, lab.host, lab.by).map(draw));
  document.querySelectorAll("[data-by]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.by === lab.by)));
  byId("tree-note").textContent = lab.by === "guid" ? "Linked by the unique ID the sensor gives each process."
    : lab.host === "RR-WS34" ? "Linked by process number. Windows had already used 6120 for Notepad, so Notepad now appears to have created the scheduled task." : "Linked by process number. It happens to work on this PC, because no number was reused.";
}

function drawDetails() {
  const process = events.find((e) => e.event === 1 && e.guid === lab.guid);
  if (!process) return;
  const facts = [["Event", `${process.id}, ${KINDS[1].toLowerCase()} (Sysmon ${process.event})`], ["Time", process.time], ["Program", process.image], ["User", process.user], ["Parent", process.parentImage ? `${process.parentImage} (PID ${process.parentPid})` : "Not recorded"], ["Command", process.command]];
  byId("facts").replaceChildren(...facts.map(([name, value]) => { const div = make("div"); div.append(make("dt", name), make("dd", value)); return div; }));
  const decoded = Endpoint.decodeCommand(process.command);
  byId("decoded-box").hidden = !decoded;
  byId("decoded").textContent = decoded || "";
  const related = events.filter((e) => e.guid === process.guid && e.event !== 1);
  const shown = related.slice(0, 6);
  byId("related").replaceChildren(...shown.map((e) => make("li", `${clock(e)}  ${KINDS[e.event]}: ${e.target || e.query}${e.status ? " (failed)" : ""}`)), ...(related.length > 6 ? [make("li", `and ${related.length - 6} more like these`)] : []));
  byId("related-box").hidden = !related.length;
}

function drawStack() {
  const pairs = Endpoint.stack(events);
  const pcs = new Set(events.map((e) => e.host)).size;
  byId("stack-rows").replaceChildren(...pairs.map((pair) => {
    const tr = make("tr");
    const th = make("th", `${pair.parent} → ${pair.child}`); th.scope = "row";
    const show = make("td");
    if (pair.hosts.size === 1) {
      const button = make("button", "Show it", "link-button");
      button.type = "button";
      button.addEventListener("click", () => { pickHost(pair.first.host, pair.first.guid); byId("tree-title").scrollIntoView({ block: "start" }); });
      show.append(button);
    }
    tr.append(th, make("td", `${pair.hosts.size} of ${pcs}`), make("td", pair.count), show);
    if (pair.hosts.size === 1) tr.className = "is-picked";
    return tr;
  }));
}

function drawRule() {
  const entry = SIGMA_RULES.find((r) => r.name === lab.rule);
  document.querySelectorAll("[data-rule]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.rule === lab.rule)));
  const hits = Sigma.run(entry.rule, events);
  const hosts = [...new Set(hits.map((e) => e.host))].sort();
  byId("rule-text").textContent = entry.text;
  byId("rule-kql").textContent = entry.kql || (entry.name.startsWith("task") ? "pySigma has no ready conversion for this event. It reads Windows security event 4698, which Sentinel keeps in the SecurityEvent table." : "No version for Defender. It has no standard table for DNS lookups by program, so this rule needs Sysmon.");
  byId("rule-result").textContent = `${hits.length} ${hits.length === 1 ? "match" : "matches"} on ${hosts.length} ${hosts.length === 1 ? "PC" : "PCs"}: ${hosts.join(", ")}.`;
  byId("rule-verdict").textContent = {
    "double-extension-shortcut": "Two PCs. n.grady opened the file on RR-WS34. On RR-WS45, v.moss has the same file and has not opened it.",
    "any-encoded-powershell": "One attack and eight false alarms a day. The inventory agent uses encoded commands on every PC. This draft was dropped.",
    "hidden-encoded-powershell": "The same idea with context: started from the desktop, and hidden or encoded. The false alarms from the inventory tool are gone.",
    "task-from-user-folder": "Finds the command that made sure the script would come back every 30 minutes.",
    "task-registered-user-script": "The same moment, seen from the other side. Windows records the new task itself, whatever program made it.",
    "powershell-dns-outside": "130 lookups that worked and 4 that failed after the PC was unplugged. This ties the traffic in the packet capture to a program."
  }[lab.rule];
}

// The first draft is not counted. It is there to show why it was replaced.
function drawRuleTests() {
  const kept = SIGMA_RULES.filter((entry) => EXPECTED[entry.name]);
  const passed = kept.filter((entry) => {
    const hosts = [...new Set(Sigma.run(entry.rule, events).map((e) => e.host))].sort();
    return JSON.stringify(hosts) === JSON.stringify(EXPECTED[entry.name]);
  });
  byId("stat-rules").textContent = `${passed.length} of ${kept.length}`;
}

// Change the attack one way at a time and run the first and current rules again.
function drawVariations() {
  const results = SigmaVariations.VARIATIONS.map((v) => ({ v, ...SigmaVariations.test(Sigma, SIGMA_RULES, events, v) }));
  const cell = (caught) => { const td = make("td"); td.append(make("span", caught ? "Caught" : "Missed", caught ? "flag" : "quiet")); return td; };
  byId("variation-rows").replaceChildren(...results.map(({ v, first, now }) => {
    const tr = make("tr");
    const th = make("th", v.change); th.scope = "row";
    th.append(make("small", v.step, "step-name"));
    tr.append(th, cell(first), cell(now), make("td", v.note));
    return tr;
  }));
  byId("variation-count").textContent = `The first versions caught ${results.filter((r) => r.first).length} of ${results.length}. These catch ${results.filter((r) => r.now).length}.`;
}

function pickHost(host, guid) {
  lab.host = host;
  byId("host").value = host;
  const processes = events.filter((e) => e.host === host && e.event === 1);
  lab.guid = guid || (processes.find(suspicious) || processes[0]).guid;
  drawTree(); drawDetails();
}

byId("rules").replaceChildren(...SIGMA_RULES.map((entry) => {
  const button = make("button", entry.rule.title, "filter-chip");
  button.type = "button";
  button.dataset.rule = entry.name;
  button.addEventListener("click", () => { lab.rule = entry.name; if (events.length) drawRule(); });
  return button;
}));
document.querySelectorAll("[data-by]").forEach((b) => b.addEventListener("click", () => { lab.by = b.dataset.by; drawTree(); }));
byId("host").addEventListener("change", (e) => pickHost(e.target.value));

fetch("data/endpoint-log.json").then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((rows) => {
  events = rows;
  const hosts = [...new Set(events.map((e) => e.host))].sort();
  byId("host").replaceChildren(...hosts.map((h) => { const o = make("option", h); o.value = h; return o; }));
  byId("stat-events").textContent = events.length;
  pickHost("RR-WS34"); drawStack(); drawRule(); drawRuleTests(); drawVariations();
}).catch(() => { byId("tree-note").textContent = "The log did not load. Try reloading the page."; });
