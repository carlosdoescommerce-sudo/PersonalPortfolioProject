"""Check the Austin auto theft statistics with PySAL, NumPy and SciPy."""
import json
import subprocess
from pathlib import Path

import numpy as np
from esda.getisord import G_Local
from esda.moran import Moran
from libpysal.weights import W
from scipy.stats import norm

DATA = Path(__file__).resolve().parent.parent / "data"
areas = json.loads((DATA / "austin-areas.json").read_text())["areas"]
auto = json.loads((DATA / "austin-auto-theft.json").read_text())["crimes"]["auto"]
counts = np.array([auto["places"][a[0]] for a in areas])
near = W({i: a[4] for i, a in enumerate(areas)}, silence_warnings=True)

# Totals must agree however they are added up.
total = sum(auto["total"])
assert total == sum(auto["month"]) == sum(auto["before"]) + sum(auto["latest"]) == sum(map(sum, auto["places"].values())) + auto["noPlace"]
print(f"{total:,} reports, {len(areas)} areas")

latest = counts[:, 4].astype(float)
score = G_Local(latest, near, transform="B", star=True, permutations=0).Zs
p = np.sort(norm.sf(score))
hot = int(np.max(np.nonzero(p <= 0.05 * np.arange(1, len(p) + 1) / len(p))[0]) + 1)
np.random.seed(1)
cluster = Moran(latest, near, permutations=999)
print(f"Highest Gi* {score.max():.3f}, {hot} hot spots, Moran's I {cluster.I:.4f} (p = {cluster.p_sim})")
assert hot == 64 and abs(score.max() - 6.0384) < 1e-3 and abs(cluster.I - 0.2648) < 1e-3


def caught(scores, year):
    picked = np.lexsort((np.arange(len(areas)), -scores))[:33]
    return counts[picked, year].sum() / counts[:, year].sum()


for year, name in ((3, "to Nov 2025"), (4, "to Nov 2026")):
    three = counts[:, year - 3:year].sum(axis=1)
    gi = G_Local(counts[:, year - 1].astype(float), near, transform="B", star=True, permutations=0).Zs
    print(f"Year {name}: three year average {caught(three, year):.1%}, hot spot score {caught(gi, year):.1%}, best possible {caught(counts[:, year], year):.1%}")
assert round(caught(counts[:, 1:4].sum(axis=1), 4), 3) == 0.176


# The ranges on the page come from redrawing the year 4,000 times. Here they come from a formula.
# If a share a of thefts falls only on list A and b only on list B, the gap is a - b, and its
# standard error over N thefts is sqrt((a + b - (a - b)^2) / N).
script = """
const G = require('./js/geo-stats.js'), areas = require('./data/austin-areas.json').areas, crimes = require('./data/austin-auto-theft.json').crimes.auto;
const counts = areas.map(a => crimes.places[a[0]]), near = areas.map(a => a[4]);
const average = y => counts.map(c => c[y - 3] + c[y - 2] + c[y - 1]);
const lists = y => ({ last: counts.map(c => c[y - 1]), gi: G.giStar(counts.map(c => c[y - 1]), near) });
const out = [];
for (const y of [3, 4]) for (const [name, scores] of Object.entries(lists(y))) {
  const A = G.top(average(y), 33), B = G.top(scores, 33), actual = counts.map(c => c[y]);
  out.push({ y, name, A, B, ...G.compareLists(A, B, actual) });
}
console.log(JSON.stringify(out));
"""
for r in json.loads(subprocess.run(["node", "-e", script], cwd=DATA.parent, capture_output=True, text=True, check=True).stdout):
    year = counts[:, r["y"]]
    n = year.sum()
    a = year[list(set(r["A"]) - set(r["B"]))].sum() / n
    b = year[list(set(r["B"]) - set(r["A"]))].sum() / n
    spread = 1.96 * np.sqrt((a + b - (a - b) ** 2) / n)
    print(f"Gap against {r['name']}, year {r['y']}: {a - b:+.1%} ({a - b - spread:+.1%} to {a - b + spread:+.1%})")
    assert abs(a - b - r["gap"]) < 1e-9
    assert abs(a - b - spread - r["low"]) < 0.0015 and abs(a - b + spread - r["high"]) < 0.0015
print("Austin: scores, hot spots, clustering, backtest and ranges all agree.")
