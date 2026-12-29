// Competing Hypotheses: score explanations by the evidence against them.
const EXAMPLE = {
  question: "How did Unit B know about the cell search before it started?",
  hypotheses: ["Staff were overheard talking about it", "Someone outside warned them by phone", "They noticed the usual signs of a search", "Nobody knew, and the unit was simply clean"],
  evidence: [
    { text: "Hiding spots had been emptied recently", trust: 3, marks: ["C", "C", "C", "I"] },
    { text: "An officer logged heavy flushing 20 minutes before the team arrived", trust: 2, marks: ["C", "C", "C", "I"] },
    { text: "The phone log shows no calls from Unit B in the two hours before", trust: 3, marks: ["C", "I", "C", "C"] },
    { text: "Search carts were parked in view of the dayroom an hour early", trust: 3, marks: ["N", "N", "C", "N"] },
    { text: "Staff were told about the search only 15 minutes before it began", trust: 3, marks: ["I", "I", "C", "N"] },
    { text: "An unsigned note says an officer told someone", trust: 1, marks: ["C", "N", "I", "I"] },
    { text: "The last two searches used the same carts on the same weekday", trust: 2, marks: ["N", "N", "C", "N"] }
  ]
};
const BLANK = { question: "", hypotheses: ["", ""], evidence: [{ text: "", trust: 2, marks: ["N", "N"] }] };
const KEY = "portfolio-hypotheses";
const MARKS = [["C", "Fits"], ["N", "Neutral"], ["I", "Conflicts"]];
const TRUST = [[3, "High"], [2, "Medium"], [1, "Low"]];
const copyOf = (value) => JSON.parse(JSON.stringify(value));

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && Array.isArray(saved.hypotheses) && Array.isArray(saved.evidence)) return saved;
  } catch (error) { /* start from the example */ }
  return copyOf(EXAMPLE);
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(board)); } catch (error) { /* the tool still works */ }
}
let board = load();

function scores(evidence = board.evidence) {
  return board.hypotheses.map((_, h) => evidence.reduce((sum, e) => sum + (e.marks[h] === "I" ? Number(e.trust) : 0), 0));
}
const leaders = (list) => { const low = Math.min(...list); return list.map((s, i) => (s === low ? i : -1)).filter((i) => i >= 0); };
const nameOf = (h) => board.hypotheses[h] || `Explanation ${h + 1}`;

function results() {
  const total = scores();
  const best = leaders(total);
  const hinge = board.evidence.map((e, i) => {
    const without = leaders(scores(board.evidence.filter((_, j) => j !== i)));
    return without.join() === best.join() ? null : { index: i, now: without };
  }).filter(Boolean);
  const same = board.evidence.map((e, i) => (new Set(e.marks).size === 1 ? i : -1)).filter((i) => i >= 0);
  return { total, best, hinge, same };
}

// Monte Carlo check: what if some of the marks and trust levels are wrong?
// Each run moves every mark one step with the chosen chance, and trust by one level 20% of the time.
const RUNS = 4000;
function robustness(errorRate) {
  const random = Stats.seeded(8);
  const wins = board.hypotheses.map(() => 0);
  const steps = ["C", "N", "I"];
  for (let run = 0; run < RUNS; run += 1) {
    const totals = board.hypotheses.map(() => 0);
    board.evidence.forEach((e) => {
      let trust = Number(e.trust);
      if (random() < 0.2) trust = Math.min(3, Math.max(1, trust + (random() < 0.5 ? -1 : 1)));
      e.marks.forEach((mark, h) => {
        let at = steps.indexOf(mark);
        if (random() < errorRate) at = at === 1 ? (random() < 0.5 ? 0 : 2) : 1;
        if (at === 2) totals[h] += trust;
      });
    });
    const best = leaders(totals);
    best.forEach((h) => { wins[h] += 1 / best.length; });
  }
  return wins.map((w) => w / RUNS);
}
let errorRate = 0.1;
function drawRobust() {
  const shares = robustness(errorRate);
  byId("error-value").textContent = `${Math.round(errorRate * 100)}%`;
  byId("robust").replaceChildren(...shares.map((s, h) => [s, h]).sort((a, b) => b[0] - a[0]).map(([share, h], i) => {
    const li = make("li", null, i === 0 ? "is-best" : "");
    const track = make("span", null, "rank-track");
    const bar = make("span", null, "rank-bar");
    bar.style.width = `${share * 100}%`;
    track.append(bar);
    li.append(make("strong", nameOf(h)), track, make("span", `${Math.round(share * 100)}%`, "rank-score"));
    return li;
  }));
}

// Second method: Bayes' rule. Each mark becomes the chance of seeing that evidence if the
// explanation were true. Better sources move the chance further from an even 50%.
const PULL = { 3: 0.4, 2: 0.25, 1: 0.1 };
const LEAN = { C: 1, N: 0, I: -1 };
const chanceOf = (mark, trust) => 0.5 + LEAN[mark] * PULL[trust];
function probabilities(evidence = board.evidence) {
  const logs = board.hypotheses.map((_, h) => evidence.reduce((sum, e) => sum + Math.log(chanceOf(e.marks[h], e.trust)), 0));
  const top = Math.max(...logs);
  const raw = logs.map((v) => Math.exp(v - top));
  const total = raw.reduce((a, b) => a + b, 0);
  return raw.map((v) => v / total);
}
// The likelihood words in Intelligence Community Directive 203.
function inWords(p) {
  return [[0.05, "almost no chance"], [0.2, "very unlikely"], [0.45, "unlikely"], [0.55, "roughly even chance"], [0.8, "likely"], [0.95, "very likely"]].find(([limit]) => p < limit)?.[1] || "almost certain";
}
function drawBayes() {
  const shares = probabilities();
  byId("bayes-rows").replaceChildren(...shares.map((p, h) => [p, h]).sort((a, b) => b[0] - a[0]).map(([p, h]) => {
    const tr = make("tr");
    const th = make("th", nameOf(h)); th.scope = "row";
    tr.append(th, make("td", p < 0.01 ? "under 1%" : `${Math.round(p * 100)}%`), make("td", inWords(p)));
    return tr;
  }));
  const strength = board.evidence.map((e, i) => {
    const chances = e.marks.map((m) => chanceOf(m, e.trust));
    return [Math.max(...chances) / Math.min(...chances), i];
  }).sort((a, b) => b[0] - a[0]);
  byId("weight-rows").replaceChildren(...strength.map(([ratio, i]) => {
    const tr = make("tr");
    const th = make("th", board.evidence[i].text || `Evidence ${i + 1}`); th.scope = "row";
    tr.append(th, make("td", ratio === 1 ? "None" : `${ratio.toFixed(1)} to 1`));
    return tr;
  }));
}

function choose(options, value, label, onChange) {
  const select = make("select");
  select.setAttribute("aria-label", label);
  options.forEach(([v, text]) => { const o = make("option", text); o.value = v; select.append(o); });
  select.value = value;
  select.addEventListener("change", () => onChange(select.value));
  return select;
}
function field(value, label, placeholder, onInput) {
  const area = make("textarea");
  area.rows = 2;
  area.value = value;
  area.placeholder = placeholder;
  area.setAttribute("aria-label", label);
  area.addEventListener("input", () => { onInput(area.value); save(); drawResult(); });
  return area;
}
function remover(label, onClick) {
  const button = make("button", "Remove", "remove-button");
  button.type = "button";
  button.setAttribute("aria-label", label);
  button.addEventListener("click", () => { onClick(); save(); drawAll(); });
  return button;
}

function drawBoard() {
  byId("question").value = board.question;
  const head = document.createElement("tr");
  head.append(make("th", "Evidence"), make("th", "Trust"));
  board.hypotheses.forEach((text, h) => {
    const th = make("th");
    th.scope = "col";
    th.append(field(text, `Explanation ${h + 1}`, `Explanation ${h + 1}`, (v) => { board.hypotheses[h] = v; }));
    if (board.hypotheses.length > 2) {
      th.append(remover(`Remove explanation ${h + 1}`, () => {
        board.hypotheses.splice(h, 1);
        board.evidence.forEach((e) => e.marks.splice(h, 1));
      }));
    }
    head.append(th);
  });
  byId("board-head").replaceChildren(head);
  byId("board-rows").replaceChildren(...board.evidence.map((e, i) => {
    const tr = document.createElement("tr");
    const th = make("th");
    th.scope = "row";
    th.append(field(e.text, `Evidence ${i + 1}`, `Evidence ${i + 1}`, (v) => { e.text = v; }));
    if (board.evidence.length > 1) th.append(remover(`Remove evidence ${i + 1}`, () => { board.evidence.splice(i, 1); }));
    const trust = make("td");
    trust.append(choose(TRUST, e.trust, `Trust in evidence ${i + 1}`, (v) => { e.trust = Number(v); save(); drawResult(); }));
    tr.append(th, trust);
    e.marks.forEach((mark, h) => {
      const td = make("td", null, `mark-${mark}`);
      td.append(choose(MARKS, mark, `Evidence ${i + 1} against explanation ${h + 1}`, (v) => { e.marks[h] = v; td.className = `mark-${v}`; save(); drawResult(); }));
      tr.append(td);
    });
    return tr;
  }));
  byId("add-hypothesis").disabled = board.hypotheses.length >= 6;
}

function drawResult() {
  const { total, best, hinge, same } = results();
  const most = Math.max(1, ...total);
  const order = total.map((s, h) => [s, h]).sort((a, b) => a[0] - b[0]);
  byId("rank").replaceChildren(...order.map(([score, h]) => {
    const li = make("li", null, best.includes(h) ? "is-best" : "");
    const bar = make("span", null, "rank-bar");
    bar.style.width = `${(score / most) * 100}%`;
    const track = make("span", null, "rank-track");
    track.append(bar);
    li.append(make("strong", nameOf(h)), track, make("span", score, "rank-score"));
    return li;
  }));
  byId("lead").textContent = best.length === 1
    ? `“${nameOf(best[0])}” has the least evidence against it.`
    : `${best.length} explanations are tied. The evidence does not separate them yet.`;
  byId("hinge").textContent = hinge.length
    ? `The answer depends on ${hinge.length === 1 ? "one item" : `${hinge.length} items`}: ${hinge.map((x) => `“${board.evidence[x.index].text || `Evidence ${x.index + 1}`}”`).join("; ")}. Check ${hinge.length === 1 ? "it" : "these"} first.`
    : "No single item changes the answer when it is taken out.";
  byId("same").textContent = same.length
    ? `${same.length} ${same.length === 1 ? "item is" : "items are"} marked the same for every explanation, so ${same.length === 1 ? "it does" : "they do"} not help you choose.`
    : "Every item helps separate at least two explanations.";
  drawRobust();
  drawBayes();
}

function drawAll() { drawBoard(); drawResult(); }

byId("error-rate").addEventListener("input", (e) => { errorRate = Number(e.target.value) / 100; drawRobust(); });
byId("export").addEventListener("click", () => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(board, null, 2)], { type: "application/json" }));
  link.download = "hypotheses.json";
  link.click();
  URL.revokeObjectURL(link.href);
});
byId("import").addEventListener("change", async (e) => {
  const status = byId("copy-status");
  try {
    const next = JSON.parse(await e.target.files[0].text());
    const good = Array.isArray(next.hypotheses) && next.hypotheses.length >= 2 && next.hypotheses.length <= 6 && Array.isArray(next.evidence) && next.evidence.length
      && next.evidence.every((x) => typeof x.text === "string" && [1, 2, 3].includes(x.trust) && Array.isArray(x.marks) && x.marks.length === next.hypotheses.length && x.marks.every((m) => "CNI".includes(m)));
    if (!good) throw new Error();
    board = { question: String(next.question || ""), hypotheses: next.hypotheses.map(String), evidence: next.evidence };
    save(); drawAll(); status.textContent = "Opened.";
  } catch (error) { status.textContent = "That file is not a saved board."; }
  e.target.value = "";
});
byId("question").addEventListener("input", (e) => { board.question = e.target.value; save(); });
byId("add-hypothesis").addEventListener("click", () => {
  board.hypotheses.push("");
  board.evidence.forEach((e) => e.marks.push("N"));
  save(); drawAll();
});
byId("add-evidence").addEventListener("click", () => {
  board.evidence.push({ text: "", trust: 2, marks: board.hypotheses.map(() => "N") });
  save(); drawAll();
});
byId("example").addEventListener("click", () => { board = copyOf(EXAMPLE); save(); drawAll(); });
byId("blank").addEventListener("click", () => { board = copyOf(BLANK); save(); drawAll(); byId("question").focus(); });
byId("copy").addEventListener("click", async () => {
  const { total, best } = results();
  const label = Object.fromEntries(MARKS);
  const trust = Object.fromEntries(TRUST);
  const text = [`Question: ${board.question}`, "", "Evidence against each explanation (lower is better):",
    ...total.map((s, h) => `- ${nameOf(h)}: ${s}${best.includes(h) ? " (least)" : ""}`), "", "Evidence:",
    ...board.evidence.map((e) => `- ${e.text} [trust: ${trust[e.trust]}] ${e.marks.map((m, h) => `${h + 1}: ${label[m]}`).join(", ")}`),
    "", byId("hinge").textContent].join("\n");
  try {
    await navigator.clipboard.writeText(text);
    byId("copy-status").textContent = "Copied.";
  } catch (error) {
    byId("copy-status").textContent = "Your browser blocked copying.";
  }
});
drawAll();
