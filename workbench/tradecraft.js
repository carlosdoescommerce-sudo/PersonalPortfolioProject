"use strict";

// The reasoning rules behind the workbench. Nothing here touches the page,
// so the same functions run in the browser and in the automated tests.

// Admiralty system: the source and the information get separate grades.
const RELIABILITY = {
  A: "Completely reliable", B: "Usually reliable", C: "Fairly reliable",
  D: "Not usually reliable", E: "Unreliable", F: "Can’t be judged yet"
};
const CREDIBILITY = {
  1: "Confirmed by other sources", 2: "Probably true", 3: "Possibly true",
  4: "Doubtful", 5: "Improbable", 6: "Can’t be judged yet"
};

// ICD 203 likelihood terms and the ranges they stand for.
const LIKELIHOOD = {
  "almost no chance": [1, 5], "very unlikely": [5, 20], "unlikely": [20, 45],
  "roughly even chance": [45, 55], "likely": [55, 80],
  "very likely": [80, 95], "almost certain": [95, 99]
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const minutes = iso => Date.parse(iso + ":00Z") / 60000;
const when = iso => Number(iso.slice(8, 10)) + " " + MONTHS[Number(iso.slice(5, 7)) - 1] + " " + iso.slice(11);

function span(mins) {
  if (mins < 60) return mins + " min";
  const d = Math.floor(mins / 1440), h = Math.floor(mins % 1440 / 60), m = mins % 60;
  return [d && d + " d", h && h + " h", m && !d && m + " min"].filter(Boolean).join(" ");
}

// How long a record took to reach the file.
const delay = record => minutes(record.filed) - minutes(record.event);

// Which records were on file at a given moment. Records are numbered from 1.
function onFile(records, iso) {
  return records.map((r, i) => [r, i + 1]).filter(([r]) => r.filed <= iso).map(([, i]) => i);
}

// Every earlier record behind this one, following citations all the way back.
function ancestors(records, number, seen = new Set()) {
  for (const n of records[number - 1].cites) {
    if (!seen.has(n)) { seen.add(n); ancestors(records, n, seen); }
  }
  return [...seen].sort((a, b) => a - b);
}

// Separate origins behind a set of records. Five documents can have one origin.
function separateOrigins(records, numbers) {
  const found = new Map();
  for (const n of numbers) for (const o of records[n - 1].origins) {
    if (!found.has(o)) found.set(o, []);
    found.get(o).push(n);
  }
  return found;
}

// What the text of each record names. "index" means only the file index does.
function mentions(file) {
  return file.records.map(r => file.names.map(([name, pattern]) => {
    const find = new RegExp(pattern);
    if (find.test(r.title + "\n" + r.body)) return [name, "text"];
    if (r.index.some(line => find.test(line))) return [name, "index"];
    return null;
  }).filter(Boolean));
}

// Competing explanations. marks[record][explanation] is "C", "N" or "I".
// Only conflicts count. A record marked the same way for every explanation
// can't help choose between them.
function scoreBoard(marks, count, skip = -1) {
  const totals = Array(count).fill(0);
  marks.forEach((row, i) => {
    if (i !== skip) row.forEach((m, j) => { if (m === "I") totals[j]++; });
  });
  const low = Math.min(...totals);
  return { totals, least: totals.map((t, j) => t === low ? j : -1).filter(j => j >= 0) };
}
const isDiagnostic = row => new Set(row).size > 1;
function pivotal(marks, count) {
  const base = scoreBoard(marks, count).least.join();
  return marks.map((_, i) => i + 1).filter(n => scoreBoard(marks, count, n - 1).least.join() !== base);
}

// Checks on one finding. Each returns a sentence the writer can act on.
const LIKELY_WORDS = /\b(likely|unlikely|likelihood|probabl[ey]|chance|almost certain(ly)?|possibl[ey])\b/i;
function checkFinding(finding, records) {
  const notes = [], cited = finding.sources || [];
  if (!cited.length) return ["Cite at least one record."];
  const origins = separateOrigins(records, cited);
  if (cited.length > 1 && origins.size === 1) {
    notes.push(`${cited.length} records, one origin (${[...origins.keys()][0]}). That counts as one source.`);
  }
  if (finding.conf === "High" && origins.size === 1) {
    notes.push("High confidence rests on a single origin. Say why that is enough, or lower it.");
  }
  if (finding.kind === "judgment" && !finding.likelihood) notes.push("Choose how likely this judgment is.");
  if (finding.kind === "fact" && LIKELY_WORDS.test(finding.text)) {
    notes.push("This is saved as a fact but uses a likelihood word. Save it as a judgment.");
  }
  if (/\bconfiden(ce|t)\b/i.test(finding.text) && LIKELY_WORDS.test(finding.text)) {
    notes.push("Likelihood and confidence are in the same sentence. ICD 203 keeps them apart.");
  }
  if (!(finding.limit || "").trim()) notes.push("Say what these records can’t show.");
  return notes;
}

const BRIEF_PARTS = {
  bottom: "Bottom line", alternative: "Alternative explanation",
  gap: "Outstanding question", next: "Recommended follow-up"
};
function checkBrief(work, file) {
  const notes = [];
  for (const [key, label] of Object.entries(BRIEF_PARTS)) {
    if (!(work.brief[key] || "").trim()) notes.push(`${label} is empty.`);
  }
  if (!work.findings.length) notes.push("Add at least one finding with a citation.");
  work.findings.forEach((f, i) => checkFinding(f, file.records).forEach(n => notes.push(`Finding ${i + 1}: ${n}`)));
  const cited = new Set(work.findings.flatMap(f => f.sources));
  for (const n of cited) if (!work.reviews[n]) notes.push(`“${file.records[n - 1].title}” is cited but not rated yet.`);
  const words = (work.brief.bottom || "").trim().split(/\s+/).filter(Boolean).length;
  if (words > 80) notes.push(`The bottom line is ${words} words. Try for 80 or fewer.`);
  return notes;
}

// Problems in the training data itself. The tests expect none.
function auditFile(file) {
  const problems = [], linked = mentions(file);
  file.records.forEach((r, i) => {
    const n = i + 1;
    if (r.event > r.filed) problems.push(`${n}: filed before it happened`);
    if (r.filed > file.due) problems.push(`${n}: filed after the brief was due`);
    for (const c of r.cites) {
      if (c === n || !file.records[c - 1]) problems.push(`${n}: cites a record that isn’t there`);
      else if (file.records[c - 1].filed > r.filed) problems.push(`${n}: cites record ${c}, which was filed later`);
    }
    if (!r.origins.length) problems.push(`${n}: has no origin`);
    if (!r.supports || !r.limit) problems.push(`${n}: is missing its fact or its limit`);
    if (!linked[i].length) problems.push(`${n}: names nothing on the link chart`);
  });
  return problems;
}

if (typeof module !== "undefined") module.exports = {
  RELIABILITY, CREDIBILITY, LIKELIHOOD, BRIEF_PARTS, minutes, when, span, delay, onFile, ancestors,
  separateOrigins, mentions, scoreBoard, isDiagnostic, pivotal, checkFinding, checkBrief, auditFile
};
