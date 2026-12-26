"""Recompute the Contact Pattern Analysis numbers without the browser code.

Needs: pip install networkx
"""
import csv
import random
from collections import defaultdict
from datetime import datetime
from pathlib import Path

import networkx as nx

ROOT = Path(__file__).resolve().parent.parent
WINDOW = 10
RUNS = 2000

calls = {}
for r in csv.DictReader(open(ROOT / "data" / "contact-records.csv")):
    if r["number"] != "555-0117":  # attorney calls are set aside
        calls.setdefault(r["call_id"], r)
groups, graph = defaultdict(list), nx.Graph()
for r in calls.values():
    groups[r["number"]].append((datetime.fromisoformat(r["start"]), int(r["minutes"]), r["booking"]))
    graph.add_edge(r["pin_holder"], r["number"])


def close_pairs(rows):
    rows = sorted(rows)
    return sum(a[2] != b[2] and (b[0] - a[0]).total_seconds() / 60 - a[1] <= WINDOW for a, b in zip(rows, rows[1:]))


rng = random.Random(1)
for number, rows in sorted(groups.items()):
    if len({r[2] for r in rows}) < 2:
        continue
    seen, hits = close_pairs(rows), 0
    for _ in range(RUNS):
        days = [r[0].date() for r in rows]
        rng.shuffle(days)
        hits += close_pairs([(datetime.combine(d, r[0].time()), r[1], r[2]) for d, r in zip(days, rows)]) >= seen
    print(f"{number}: {len(rows)} calls, {seen} close pairs, p = {(hits + 1) / (RUNS + 1):.4f}")
    if number == "555-0142":
        assert (len(rows), seen, hits) == (29, 11, 0)
top = sorted(nx.betweenness_centrality(graph).items(), key=lambda kv: -kv[1])[:4]
print("Betweenness:", ", ".join(f"{k} {v:.3f}" for k, v in top))
assert top[0][0] == "555-0125"
