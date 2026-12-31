"""Austin auto theft: a rolling forecast every four weeks, with machine learning against simple rules.

Needs: pip install numpy scikit-learn
Every forecast uses only what was known on the day it would have been made.
Writes data/austin-forecast.json for the project page.
"""
import json
from pathlib import Path

import numpy as np
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.linear_model import PoissonRegressor
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parent.parent
areas = json.loads((ROOT / "data" / "austin-areas.json").read_text())["areas"]
ids = {a[0]: i for i, a in enumerate(areas)}
n, STEP, PICK = len(areas), 28, 33
DAYS = 1826
periods = DAYS // STEP  # 65 blocks of four weeks
first = DAYS - periods * STEP

reports = {k: np.zeros((n, periods)) for k in ("auto", "vehicle", "burglary")}
days = {}
for line in (ROOT / "data" / "austin-days.txt").read_text().splitlines():
    if line.startswith("#"):
        continue
    crime, area, gaps = line.split(" ")
    if area not in ids:
        continue
    when = np.cumsum([int(g, 36) for g in gaps.split(",")])
    if crime == "auto":
        days[area] = when
    for d in when:
        if d >= first:
            reports[crime][ids[area], (d - first) // STEP] += 1
auto = reports["auto"]
near = np.zeros((n, n))
for i, a in enumerate(areas):
    near[i, a[4]] = 1
size = np.array([a[3] for a in areas], float)


def mean(x, t, back):
    return x[:, max(0, t - back):t].mean(axis=1)


def faded(x, t, half):
    w = 0.5 ** (np.arange(t)[::-1] / half)
    return (x[:, :t] * w).sum(axis=1) / w.sum()


def hot_spot(x):
    """Getis-Ord Gi* with the area itself included."""
    w = near + np.eye(n)
    k = w.sum(axis=1)
    m, s = x.mean(), x.std()
    return (w @ x - m * k) / (s * np.sqrt((n * k - k**2) / (n - 1)))


def features(t):
    """What a planner would know about each area at the start of period t."""
    cols = [np.log1p(mean(auto, t, b)) for b in (1, 3, 6, 13, 26)]
    cols += [np.log1p(faded(auto, t, 13)), np.log1p(near @ mean(auto, t, 13) / near.sum(axis=1).clip(1)), np.log1p(near @ mean(auto, t, 3) / near.sum(axis=1).clip(1))]
    cols += [np.log1p(mean(reports[c], t, 13)) for c in ("vehicle", "burglary")]
    cols += [np.log1p(size), np.full(n, np.log1p(auto[:, max(0, t - 3):t].sum())), np.full(n, np.sin(2 * np.pi * t / 13)), np.full(n, np.cos(2 * np.pi * t / 13))]
    return np.column_stack(cols)


START, FIRST_TEST = 26, 39
X = {t: features(t) for t in range(START, periods)}


def learned(t, make):
    past = range(START, t)
    return make().fit(np.vstack([X[s] for s in past]), np.concatenate([auto[:, s] for s in past])).predict(X[t])


MODELS = {
    "last": ("Last four weeks", lambda t: mean(auto, t, 1)),
    "half": ("Last 6 months", lambda t: mean(auto, t, 6)),
    "year": ("Last 12 months", lambda t: mean(auto, t, 13)),
    "two": ("Last 2 years", lambda t: mean(auto, t, 26)),
    "faded": ("Fading average", lambda t: faded(auto, t, 13)),
    "hot": ("Hot spot score", lambda t: hot_spot(mean(auto, t, 13))),
    "poisson": ("Poisson regression", lambda t: learned(t, lambda: make_pipeline(StandardScaler(), PoissonRegressor(alpha=1e-3, max_iter=2000)))),
    "trees": ("Gradient boosted trees", lambda t: learned(t, lambda: HistGradientBoostingRegressor(loss="poisson", learning_rate=0.05, max_iter=150, max_leaf_nodes=8, min_samples_leaf=200, l2_regularization=5, random_state=1))),
}
tests = range(FIRST_TEST, periods)
caught, error = {k: [] for k in MODELS}, {k: [] for k in MODELS}
best = []
for t in tests:
    real = auto[:, t]
    best.append(np.sort(real)[-PICK:].sum())
    for key, (_, rule) in MODELS.items():
        guess = rule(t)
        caught[key].append(real[np.lexsort((np.arange(n), -guess))[:PICK]].sum())
        if key != "hot":
            g = np.maximum(guess, 0.01)
            error[key].append(2 * (np.where(real > 0, real * np.log(np.where(real > 0, real, 1) / g), 0) - (real - g)).sum())
total = np.array([auto[:, t].sum() for t in tests])
best = np.array(best)

rng = np.random.default_rng(4)
blocks = [np.concatenate([np.arange(s, s + 4) % len(total) for s in rng.integers(0, len(total), -(-len(total) // 4))])[:len(total)] for _ in range(4000)]
out = {"periods": len(total), "days": STEP, "thefts": int(total.sum()), "areas": n, "picked": PICK, "best": round(best.sum() / total.sum(), 4), "models": []}
base = np.array(caught["year"])
for key, (name, _) in MODELS.items():
    c = np.array(caught[key])
    gap = np.array([(c[b].sum() - base[b].sum()) / total[b].sum() for b in blocks])
    out["models"].append({"key": key, "name": name, "caught": round(c.sum() / total.sum(), 4), "pei": round(c.sum() / best.sum(), 4), "deviance": round(float(np.sum(error[key])), 1) if error[key] else None,
                          "gap": [round((c.sum() - base.sum()) / total.sum(), 4), *np.round(np.percentile(gap, [2.5, 97.5]), 4).tolist()], "byPeriod": [round(float(v), 4) for v in c / total]})

# Near repeats: is a theft followed by another in the same area within a week more often than that area's month explains?
starts = np.cumsum([0] + [(31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31)[(11 + m) % 12] + (((11 + m) % 12 == 1) and (2021 + (11 + m) // 12) % 4 == 0) for m in range(60)])
assert starts[-1] == DAYS
month = np.searchsorted(starts, np.arange(DAYS), side="right") - 1
low, span = starts[:-1], np.diff(starts)


def pairs(v, reach=7):
    c = np.bincount(v, minlength=DAYS)
    return np.array([(c[g:] * c[:DAYS - g]).sum() for g in range(1, reach + 1)])


lists = [v for v in days.values() if len(v) > 1]
seen = sum(pairs(v) for v in lists)
fake = np.array([sum(pairs(low[month[v]] + rng.integers(0, span[month[v]])) for v in lists) for _ in range(499)])
out["repeat"] = {"seen": int(seen.sum()), "expected": round(float(fake.sum(axis=1).mean()), 1), "p": round((int((fake.sum(axis=1) >= seen.sum()).sum()) + 1) / 500, 3), "ratio": round(float(seen.sum() / fake.sum(axis=1).mean()), 3),
                 "byDay": [[int(s), round(float(f), 1)] for s, f in zip(seen, fake.mean(axis=0))]}
(ROOT / "data" / "austin-forecast.json").write_text(json.dumps(out, separators=(",", ":")) + "\n")
print(f"{out['periods']} forecasts, {out['thefts']:,} thefts, best possible {out['best']:.1%}")
for m in out["models"]:
    print(f"{m['name']:24} caught {m['caught']:.1%}  PEI {m['pei']:.2f}  gap to last 12 months {m['gap'][0]:+.1%} ({m['gap'][1]:+.1%} to {m['gap'][2]:+.1%})  deviance {m['deviance']}")
print("Near repeats", out["repeat"])
