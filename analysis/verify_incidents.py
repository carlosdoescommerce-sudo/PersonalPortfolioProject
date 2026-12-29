"""Recompute the Jail Incident Rates numbers with SciPy. Needs: pip install scipy"""
import csv
from collections import Counter
from pathlib import Path

from scipy import stats

ROOT = Path(__file__).resolve().parent.parent
PEOPLE = {"A": 62, "B": 58, "C": 118, "D": 64, "E": 34, "F": 24}
DAYS = 84

rows = list(csv.DictReader(open(ROOT / "data" / "incident-reports.csv")))
events = {r["event_id"]: r["unit"] for r in rows}
counts = Counter(events.values())
total, people = sum(counts.values()), sum(PEOPLE.values())
p = {u: stats.binomtest(counts[u], total, PEOPLE[u] / people).pvalue for u in PEOPLE}
holm, running = {}, 0.0
for rank, u in enumerate(sorted(p, key=p.get)):
    running = max(running, min(1, p[u] * (len(p) - rank)))
    holm[u] = running
print(f"{len(rows)} reports, {total} events, jail rate {total / (people * DAYS) * 1000:.2f}")
for u in PEOPLE:
    rate = counts[u] / (PEOPLE[u] * DAYS) * 1000
    rest = (total - counts[u]) / ((people - PEOPLE[u]) * DAYS) * 1000
    print(f"Unit {u}: {counts[u]:3d} events, rate {rate:.2f}, ratio {rate / rest:.2f}, p {p[u]:.5f}, Holm {holm[u]:.4f}")
assert (len(rows), total, counts["E"]) == (117, 91, 18)
assert abs(p["E"] - 0.00323) < 1e-5 and abs(holm["E"] - 0.0194) < 1e-3

# Power: how often would the corrected test notice Unit E at twice the usual rate?
import numpy as np

rng = np.random.default_rng(1)
base, exposure_e, exposure_rest = 3.0093, 2.856, 27.384
a = rng.poisson(base * 2 * exposure_e, 20000)
b = rng.poisson(base * exposure_rest, 20000)
seen = {}
share = exposure_e / (exposure_e + exposure_rest)
for pair in set(zip(a.tolist(), b.tolist())):
    seen[pair] = stats.binomtest(pair[0], sum(pair), share).pvalue < 0.05 / 6 if sum(pair) else False
power = np.mean([seen[p] for p in zip(a.tolist(), b.tolist())])
print(f"Power for Unit E at twice the rate, 20,000 simulations: {power:.3f}")
assert abs(power - 0.418) < 0.015
