"use strict";
// Draws the knowledge base map, search box and test results.
Promise.all(["data/knowledge-base.json", "data/kb-audit.json"].map((u) => fetch(u).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }))).then(([kb, audit]) => {
  const { pages, links } = kb, ready = KbSearch.prepare(pages);
  const LIVE = "https://carlosgomezmurillo15-bit.github.io/gomezknowledgebase/";
  const plain = (t) => t.replace(/^\d+\./, "");
  const pageLink = (i) => { const a = make("a", plain(pages[i].title), "inline-link"); a.href = LIVE + pages[i].id.replace(/index$/, ""); a.target = "_blank"; a.rel = "noopener"; return a; };
  const group = new Map(audit.groups.flatMap((g, k) => g.map((i) => [i, k])));

  // Map
  const W = 760, H = 470, spot = Object.fromEntries(Object.entries(audit.layout).map(([i, [x, y]]) => [i, [W / 2 + x * (W / 2 - 40), H / 2 + y * (H / 2 - 34)]]));
  const svg = byId("map"); let focus = null;
  function drawMap() {
    svg.replaceChildren();
    links.filter(([a, b]) => spot[a] && spot[b]).forEach(([a, b]) => svg.append(svgNode("line", { x1: spot[a][0], y1: spot[a][1], x2: spot[b][0], y2: spot[b][1], class: `kb-edge${focus !== null && (a === focus || b === focus) ? " is-on" : ""}` })));
    Object.entries(spot).forEach(([key, [x, y]]) => {
      const i = Number(key), g = svgNode("g", { class: `kb-node group-${group.get(i)}${focus === i ? " is-on" : ""}` });
      g.append(svgNode("circle", { cx: x, cy: y, r: 13 }), svgNode("text", { x, y: y + 4.5, "text-anchor": "middle" }, pages[i].section[0]));
      addTip(g, [plain(pages[i].title), `Folder: ${pages[i].section.slice(2).replace(/-/g, " ")}`, `${links.filter((l) => l[1] === i).length} pages link here`]);
      g.addEventListener("click", () => { focus = focus === i ? null : i; drawMap(); });
      svg.append(g);
    });
  }
  drawMap();
  const titles = ["Train and race", "Recover and fuel", "Move well and stay healthy"];
  const order = audit.groups.map((g) => g.some((i) => pages[i].id.includes("interval")) ? 0 : g.some((i) => pages[i].id.includes("hydration")) ? 1 : 2);
  byId("groups").replaceChildren(...audit.groups.map((g, k) => {
    const tr = make("tr"), th = make("th"), td = make("td"); th.scope = "row"; th.append(make("span", null, `swatch group-${k}`), document.createTextNode(titles[order[k]]));
    g.forEach((i, n) => { if (n) td.append(", "); td.append(pageLink(i)); }); tr.append(th, td); return tr;
  }));

  // Search
  function find() {
    const q = byId("query").value, hits = KbSearch.search(ready, pages, q).slice(0, 5), old = KbSearch.search(ready, pages, q, "title").slice(0, 5);
    const fill = (id, list) => byId(id).replaceChildren(...(list.length ? list.map((h) => { const li = make("li"); li.append(pageLink(h.i)); return li; }) : [make("li", "No page matches.")]));
    fill("hits", hits); fill("old-hits", old);
  }
  byId("query").addEventListener("input", find);
  document.querySelectorAll("[data-query]").forEach((b) => b.addEventListener("click", () => { byId("query").value = b.dataset.query; find(); }));
  find();
  const total = KbSearch.QUESTIONS.length;
  byId("score").replaceChildren(...KbSearch.evaluate(ready, pages).map((e) => {
    const tr = make("tr"); if (e.way === "plain") tr.className = "is-selected";
    tr.append(Object.assign(make("th", KbSearch.WAYS[e.way]), { scope: "row" }), make("td", `${e.first} of ${total}`), make("td", `${e.top3} of ${total}`), make("td", e.mrr.toFixed(2))); return tr;
  }));
  const last = KbSearch.evaluate(ready, pages).at(-1);
  byId("misses").replaceChildren(...KbSearch.QUESTIONS.map(([q, a], n) => [q, a, last.places[n]]).filter(([, , p]) => p === 0 || p > 3).map(([q, a, p]) => { const li = make("li", `“${q}” `); li.append(make("span", p ? `The right page came ${p}th. It is ` : "The right page was not found. It is "), pageLink(a[0]), "."); return li; }));
}).catch(() => { byId("hits").replaceChildren(make("li", "The knowledge base data didn’t load. Refresh the page to try again.")); });
