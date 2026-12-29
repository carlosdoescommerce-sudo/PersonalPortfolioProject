"""Check the Austin auto theft statistics with PySAL, NumPy and SciPy."""
import json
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
