"""Can a computer's own habits give an attack away, with no rules at all?

Learns which program usually starts which on seven ordinary Windows computers, then
measures how surprising every program start is in the 542 recorded attacks.

  surprise = -log2 P(child | parent), smoothed toward how common the child is overall

Fairness: a normal computer is always scored by a model that never saw it. The alert
line is set on normal computers only, at a fixed number of alerts per 1,000 program
starts. A long recording can cross any line by luck, so the luck is worked out too.

Usage: REAL_ATTACK_DATA=<folder> python rarity.py      Needs: duckdb, and load.py run first
"""
import glob
import json
import math
import os
import re
from collections import Counter, defaultdict
from pathlib import Path

import duckdb

ROOT = Path(__file__).resolve().parents[2]
W = Path(os.environ["REAL_ATTACK_DATA"])
NORMAL = ["win7-x86", "win10-client", "win2022-evtx", "win11-client", "win11-client-2023", "win2022-ad", "win2022-0-20348-azure"]
SETS = {"practice": 114, "final": 278, "third": 150}
db = duckdb.connect()


def name(path):
    """C:\\Program Files\\App\\app-1.2.3.exe -> app-#.exe, so versions and random numbers don't look new."""
    base = re.split(r"[\\/]", (path or "").lower())[-1]
    base = re.sub(r"\{?[0-9a-f]{8}-?[0-9a-f-]{8,}\}?", "#", base)
    return re.sub(r"\d+(\.\d+)*", "#", base) or "(none)"


def place(path):
    """The kind of folder a program runs from."""
    p = (path or "").lower()
    for kind, pattern in (("windows", r"\\windows\\(system32|syswow64|winsxs|servicing|microsoft\.net)\\"), ("temp", r"\\(temp|tmp)\\"), ("windows", r"^c:\\windows\\"), ("programs", r"\\(program files|programdata)"), ("user", r"\\users\\")):
        if re.search(pattern, p):
            return kind
    return "other"


def starts(source):
    files = glob.glob(str(W / "pq" / source / "process_creation" / "*.parquet")) or glob.glob(str(W / "tables" / source / "process_creation" / "*.parquet"))
    return db.execute("select _rec, coalesce(ParentImage,''), coalesce(Image,''), coalesce(CommandLine,'') from read_parquet(?, union_by_name=true) where EventID='1'", [files]).fetchall()


def short(event):
    rec, p, c, line = event
    return rec, (name(p), place(p)), (name(c), place(c)), line


class Habits:
    """Counts of who starts whom. Pairs never seen fall back on how common the child is."""
    def __init__(self, events, strength=2.0):
        self.pair, self.parent, self.child, self.total, self.k = Counter(), Counter(), Counter(), 0, strength
        self.learn(events)

    def learn(self, events, times=1):
        for _, p, c, _ in events:
            self.pair[p, c] += times; self.parent[p] += times; self.child[c] += times; self.total += times

    def surprise(self, p, c):
        common = (self.child[c] + 0.5) / (self.total + 0.5 * (len(self.child) + 1))
        return -math.log2((self.pair[p, c] + self.k * common) / (self.parent[p] + self.k))


normal = {m: [short(e) for e in starts(m)] for m in NORMAL}
attacks = {s: [short(e) for e in starts(s)] for s in SETS}
everyone = Habits([e for m in NORMAL for e in normal[m]])

BUDGETS = [1, 5, 10, 20, 50]


def alert_lines(extra):
    """Alert lines from normal computers only. Each is scored by a model that never saw it."""
    scores = {}
    for m in NORMAL:
        others = Habits([e for o in NORMAL if o != m for e in normal[o]] + extra)
        scores[m] = [others.surprise(p, c) for _, p, c, _ in normal[m]]
    flat = sorted((s for m in NORMAL for s in scores[m]), reverse=True)
    lines = {b: flat[int(len(flat) * b / 1000)] for b in BUDGETS}
    rates = {b: sum(x > line for x in flat) / len(flat) for b, line in lines.items()}
    return lines, rates, scores


results = {s: json.loads((W / f"results-{s}.json").read_text()) for s in SETS}
levels = {}
for r in results.values():
    for x in r["sets"]["public"]["rows"]:
        levels[x["rule"]] = x["level"]
HIGH = {"medium", "high", "critical"}

out = {"normalStarts": sum(len(v) for v in normal.values()), "computers": {m: len(normal[m]) for m in NORMAL}, "pairs": len(everyone.pair), "sets": {}, "examples": []}
for s, size in SETS.items():
    by = defaultdict(list)
    for e in attacks[s]:
        by[e[0]].append(e)
    seen = results[s]["sets"]["public"]["perRecording"]
    rules = {rec for rec in by if any(levels.get(x) in HIGH and x.startswith("proc_creation") for x in seen.get(rec, []))}
    out["sets"][s] = {"recordings": len(by), "ofAll": size, "publicProcessRules": len(rules)}
    # "local" also learns the habits of the lab itself, from every other recording made there.
    lab = Habits([e for m in NORMAL for e in normal[m]] + attacks[s])
    for kind in ("general", "local"):
        best = {}
        for rec, events in by.items():
            if kind == "local":
                lab.learn(events, -1)
            model = lab if kind == "local" else everyone
            best[rec] = (*max(((model.surprise(p, c), p, c, line) for _, p, c, line in events), key=lambda x: x[0]), len(events))
            if kind == "local":
                lab.learn(events)
        lines, rates, scores = alert_lines(attacks[s] if kind == "local" else [])
        table = {}
        for b, line in lines.items():
            caught = {rec for rec, x in best.items() if x[0] > line}
            luck = sum(1 - (1 - rates[b]) ** x[4] for x in best.values())
            if kind == "local" and b == 20 and s != "practice":
                for rec in sorted(caught - rules, key=lambda r: -best[r][0]):
                    score, p, c, _, n = best[rec]
                    out["examples"].append([s, rec, p[0], c[0], c[1], n])
            table[b] = {"per1000": round(1000 * rates[b], 1), "caught": len(caught), "byLuck": round(luck, 1), "newToRules": len(caught - rules), "together": len(caught | rules)}
        out["sets"][s][kind] = table
        print(s, kind, len(by), "rules", len(rules), json.dumps(table))
(ROOT / "data" / "process-rarity.json").write_text(json.dumps(out, indent=1) + "\n")

# The habits themselves, so js/habits.js can score a log in the browser. Names and counts only.
names = sorted({x for pair in everyone.pair for x in pair})
at = {x: i for i, x in enumerate(names)}
pairs = sorted([at[p], at[c], n] for (p, c), n in everyone.pair.items())
(ROOT / "data" / "program-habits.json").write_text(json.dumps({"source": "evtx-baseline by Nextron Systems, Apache License 2.0", "computers": len(NORMAL), "starts": everyone.total, "names": names, "pairs": pairs}, separators=(",", ":")) + "\n")
for e in out["examples"]:
    print(e)
