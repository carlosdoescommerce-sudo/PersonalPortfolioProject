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

// SHA-256, written out so the log can be sealed without waiting on the browser.
function sha256(text) {
  const rotate = (x, n) => (x >>> n) | (x << (32 - n));
  const primes = [];
  for (let n = 2; primes.length < 64; n++) if (primes.every(p => n % p)) primes.push(n);
  const fraction = x => ((x - Math.floor(x)) * 2 ** 32) | 0;
  const K = primes.map(p => fraction(Math.cbrt(p)));
  const H = primes.slice(0, 8).map(p => fraction(Math.sqrt(p)));
  const bytes = [...new TextEncoder().encode(text)], bits = bytes.length * 8;
  bytes.push(128);
  while (bytes.length % 64 !== 56) bytes.push(0);
  for (let i = 7; i >= 0; i--) bytes.push(Math.floor(bits / 2 ** (8 * i)) & 255);
  for (let at = 0; at < bytes.length; at += 64) {
    const w = Array.from({ length: 16 }, (_, i) => (bytes[at + 4 * i] << 24) | (bytes[at + 4 * i + 1] << 16) | (bytes[at + 4 * i + 2] << 8) | bytes[at + 4 * i + 3]);
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15], b = w[i - 2];
      w[i] = (w[i - 16] + (rotate(a, 7) ^ rotate(a, 18) ^ (a >>> 3)) + w[i - 7] + (rotate(b, 17) ^ rotate(b, 19) ^ (b >>> 10))) | 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const one = (h + (rotate(e, 6) ^ rotate(e, 11) ^ rotate(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const two = ((rotate(a, 2) ^ rotate(a, 13) ^ rotate(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      [h, g, f, e, d, c, b, a] = [g, f, e, (d + one) | 0, c, b, a, (one + two) | 0];
    }
    [a, b, c, d, e, f, g, h].forEach((v, i) => { H[i] = (H[i] + v) | 0; });
  }
  return H.map(v => (v >>> 0).toString(16).padStart(8, "0")).join("");
}

// The activity log, newest first. Each line is sealed with the seal of the line before it,
// so changing or removing an old line breaks every seal after it.
const sealOf = (line, before) => sha256([before, line.n, line.at, line.text].join("|"));
function addLine(log, text, at) {
  const last = log[0];
  const line = { n: (last?.n || 0) + 1, text, at };
  line.seal = sealOf(line, last?.seal || "start");
  return [line, ...log];
}
function checkLog(log) {
  const lines = [...log].reverse();
  let before = "start";
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].n !== i + 1) return { ok: false, line: i + 1, why: "a line is missing" };
    if (lines[i].seal !== sealOf(lines[i], before)) return { ok: false, line: i + 1, why: "this line was changed" };
    before = lines[i].seal;
  }
  return { ok: true, lines: lines.length, seal: before };
}

// How closely two raters agree, beyond what chance would give. Cohen's kappa with squared
// weights, so being one grade apart costs far less than being four apart.
function agreement(pairs, size) {
  const n = pairs.length, row = Array(size).fill(0), column = Array(size).fill(0);
  let seen = 0;
  for (const [a, b] of pairs) { row[a]++; column[b]++; seen += (a - b) ** 2; }
  let chance = 0;
  for (let i = 0; i < size; i++) for (let j = 0; j < size; j++) chance += row[i] * column[j] * (i - j) ** 2 / n;
  return { n, same: pairs.filter(([a, b]) => a === b).length, kappa: chance ? 1 - seen / chance : null };
}

if (typeof module !== "undefined") module.exports = {
  RELIABILITY, CREDIBILITY, LIKELIHOOD, BRIEF_PARTS, minutes, when, span, delay, onFile, ancestors,
  separateOrigins, mentions, scoreBoard, isDiagnostic, pivotal, checkFinding, checkBrief, auditFile,
  sha256, addLine, checkLog, agreement
};
