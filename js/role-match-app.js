"use strict";
// Draws Cyber Role Match. The scoring lives in text-match.js and role-match.js.
const LISTS = {
  army: ["Prepare all-source intelligence products to support the command", "Set up and maintain databases and automated intelligence systems", "Receive and process incoming information", "Judge incoming information for significance and reliability", "Define the operational environment and describe how it affects operations", "Assess the threat and identify likely courses of action", "Give intelligence support to targeting", "Analyze information and present findings and intelligence products"],
  corrections: ["Supervise inmates and keep the housing unit safe and secure", "Write incident reports and keep accurate logs", "Observe behavior and report warning signs and suspicious activity", "Search people, property and cells for contraband and keep evidence", "Respond to emergencies and incidents", "Brief the next shift on open problems", "Follow policy, procedure and law", "Keep confidential records private"]
};
LISTS.both = [...LISTS.army, ...LISTS.corrections];
const percent = (x) => `${Math.round(x * 100)}%`;
Promise.all(["data/nice-2.2.0.json", "data/role-match-test.json"].map((u) => fetch(u).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }))).then(([nice, test]) => {
  const index = RoleMatch.indexRoles(nice);
  let chosen = 0, order = [];
  const duties = () => byId("duties").value.split("\n").map((s) => s.trim()).filter(Boolean);
  function detail() {
    const role = nice.roles[order[chosen].i], list = duties();
    byId("role-name").textContent = role[1]; byId("role-text").textContent = role[2]; byId("role-id").textContent = `NICE work role ${role[0]}. ${role[3].filter((x) => x[0] === "T").length} tasks and ${role[3].filter((x) => x[0] === "S").length} skills.`;
    const found = RoleMatch.evidence(nice, role, list, 5);
    byId("matches").replaceChildren(...(found.length ? found.map((m) => { const tr = make("tr"); tr.append(Object.assign(make("th", m.duty), { scope: "row" }), make("td", `${m.text} (${m.id})`)); return tr; })
      : [(() => { const tr = make("tr"), td = make("td", "No single duty lines up closely with one task or skill. The match comes from shared words across the list."); td.colSpan = 2; tr.append(td); return tr; })()]));
    // Tasks that are special to this role and that the list says nothing about.
    const uses = new Map(); nice.roles.forEach((r) => r[3].forEach((id) => uses.set(id, (uses.get(id) || 0) + 1)));
    const text = TextMatch.count(TextMatch.tokens(list.join(" ")));
    const gaps = role[3].filter((id) => id[0] === "T").map((id) => ({ id, uses: uses.get(id), shared: new Set(TextMatch.tokens(nice.tasks[id])).size ? [...new Set(TextMatch.tokens(nice.tasks[id]))].filter((t) => text.has(t)).length : 0 }))
      .sort((a, b) => a.shared - b.shared || a.uses - b.uses || a.id.localeCompare(b.id)).slice(0, 5);
    byId("gaps").replaceChildren(...gaps.map((g) => make("li", `${nice.tasks[g.id]} (${g.id})`)));
  }
  function draw() {
    const list = duties();
    byId("count").textContent = `${list.length} ${list.length === 1 ? "duty" : "duties"}`;
    if (list.length < 3) { byId("lead").textContent = "Add at least three duties, one on each line."; return; }
    order = RoleMatch.rank(index, list.join(" . ")).slice(0, 8);
    if (!order[0].score) { byId("lead").textContent = "None of these words appear in the framework. Try plainer duties."; return; }
    const steady = RoleMatch.stability(index, list, { rounds: 400 });
    chosen = Math.min(chosen, 7);
    byId("lead").textContent = `Closest three: ${order.slice(0, 3).map((x) => nice.roles[x.i][1]).join(", ")}.`;
    byId("roles").replaceChildren(...order.map((x, n) => {
      const li = make("li"), b = make("button"), top = make("span", nice.roles[x.i][1]), bar = make("span", null, "rank-track"), fill = make("span", null, "rank-bar");
      b.type = "button"; b.className = "role-pick"; b.setAttribute("aria-pressed", String(n === chosen));
      fill.style.width = percent(x.score / order[0].score); bar.append(fill);
      b.append(top, bar, make("small", `In the top three in ${percent(steady.top3[x.i])} of reshuffled lists`));
      b.addEventListener("click", () => { chosen = n; draw(); byId("roles").children[n].firstChild.focus(); });
      li.append(b); return li;
    }));
    detail();
  }
  const names = { overlap: "Count shared words", bm25: "BM25", tfidf: "TF-IDF, used here" };
  byId("test-rows").replaceChildren(...["overlap", "bm25", "tfidf"].map((m) => {
    const t = test.eight[m], tr = make("tr"); if (m === "tfidf") tr.className = "is-selected";
    tr.append(Object.assign(make("th", names[m]), { scope: "row" }), make("td", percent(t.first / t.trials)), make("td", percent(t.top3 / t.trials)));
    return tr;
  }), (() => { const tr = make("tr"); tr.append(Object.assign(make("th", "Guessing"), { scope: "row" }), make("td", "2%"), make("td", "7%")); return tr; })());
  let wait;
  byId("duties").addEventListener("input", () => { clearTimeout(wait); wait = setTimeout(() => { chosen = 0; draw(); }, 250); });
  document.querySelectorAll("[data-list]").forEach((b) => b.addEventListener("click", () => { byId("duties").value = LISTS[b.dataset.list].join("\n"); chosen = 0; draw(); }));
  byId("duties").value = LISTS.army.join("\n"); draw();
}).catch(() => { byId("lead").textContent = "The framework data didn’t load. Refresh the page to try again."; });
