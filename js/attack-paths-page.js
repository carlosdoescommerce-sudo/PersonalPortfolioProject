// Red River report: turn fixes on and see which routes are still open.
const { FIXES, STEPS, ROUTES, open: openRoutes, smallestSets } = AttackPaths;
const fixNames = Object.fromEntries(FIXES.map((f) => [f.id, f.name]));
const chosenFixes = new Set(["mfa"]);

function drawPaths() {
  const left = new Set(openRoutes([...chosenFixes]));
  byId("route-rows").replaceChildren(...ROUTES.map((r) => {
    const tr = make("tr", null, r.seen ? "is-picked" : "");
    const th = make("th", r.steps.map((s) => STEPS[s].name).join(" → ")); th.scope = "row";
    const state = make("td"); state.append(make("span", left.has(r) ? "Open" : "Closed", left.has(r) ? "flag" : "quiet"));
    tr.append(th, make("td", r.seen ? "Yes" : "No"), state);
    return tr;
  }));
  const seen = [...left].filter((r) => r.seen).length;
  byId("route-count").textContent = left.size
    ? `${left.size} of ${ROUTES.length} routes still open. ${seen ? `${seen === 1 ? "One of them was" : "Two of them were"} used in this case.` : "Both routes used in this case are closed."}`
    : `All ${ROUTES.length} routes are closed.`;
}
byId("fixes").replaceChildren(...FIXES.map((f) => {
  const li = make("li"); const label = make("label"); const box = make("input");
  box.type = "checkbox"; box.id = `fix-${f.id}`; box.checked = chosenFixes.has(f.id);
  box.addEventListener("change", () => { if (box.checked) chosenFixes.add(f.id); else chosenFixes.delete(f.id); drawPaths(); });
  const text = make("span", f.name); if (f.note) text.append(make("small", f.note));
  label.append(box, text); li.append(label);
  return li;
}));
const listSets = (id, sets) => byId(id).replaceChildren(...sets.map((s) => make("li", s.map((x, i) => (i ? fixNames[x].charAt(0).toLowerCase() + fixNames[x].slice(1) : fixNames[x])).join(", and "))));
listSets("sets-case", smallestSets(ROUTES.filter((r) => r.seen)));
listSets("sets-all", smallestSets());
drawPaths();
