"""New York City jails: what does an attack add to the risk over the next few days?

Needs: pip install numpy scipy
A discrete Hawkes model, written so that every day is predicted only from earlier days:
    expected attacks today = floor + (1 - n) x slow level + n x fast level
The slow level is the jail's own recent history, fading over weeks. The fast level reacts to attacks in the last few days.
n is the share of the forecast that belongs to the fast part. If attacks do not set off more attacks, n is 0.
A first version drew the background as a smooth curve through the whole period. It soaked up the very effect it was
meant to measure, so planted follow-ups came back as zero. The simulation at the end is the test that caught it.
Writes data/jail-hawkes.json for the project page.
"""
import json
from datetime import date
from pathlib import Path

import numpy as np
from scipy.stats import chi2, kstest

ROOT = Path(__file__).resolve().parent.parent
data = json.loads((ROOT / "data" / "nyc-jails.json").read_text())
base = date.fromisoformat(data["from"])
DAYS = (date.fromisoformat(data["to"]) - base).days + 1
split = {k: np.delete(np.array(v), data["sameHour"].get(k, [])) for k, v in data["attacks"].items()}
NAMES = sorted(k for k, v in split.items() if len(v) >= 100)
Y = np.array([np.bincount(split[k], minlength=DAYS) for k in NAMES], float)
SLOW, FAST = (14, 21, 28, 42, 56, 84, 112, 168), (1, 2, 3, 5)
SHARE = np.concatenate([np.arange(0, 0.2, 0.005), np.arange(0.2, 0.61, 0.02)])
FLOOR, WARM = 0.004, 120
rng = np.random.default_rng(8)


def level(y, half):
    """Average attacks a day so far, with older days counting for less. Uses only days before today."""
    keep = 0.5 ** (1 / half)
    out = np.zeros_like(y)
    now = np.zeros(y.shape[0])
    for d in range(1, y.shape[1]):
        now = keep * now + (1 - keep) * y[:, d - 1]
        out[:, d] = now
    return out


def surface(y):
    """Log likelihood for every slow half life, fast half life and share."""
    slow, fast = {h: level(y, h) for h in SLOW}, {h: level(y, h) for h in FAST}
    use = np.zeros_like(y, bool)
    use[:, WARM:] = level(y, 60)[:, WARM:] > 0.01  # a jail that has been empty for months is skipped
    t = y[use]
    out = np.zeros((len(SLOW), len(FAST), len(SHARE)))
    for i, s in enumerate(SLOW):
        for j, f in enumerate(FAST):
            a, b = slow[s][use], fast[f][use]
            for k, n in enumerate(SHARE):
                mu = FLOOR + (1 - n) * a + n * b
                out[i, j, k] = (t * np.log(mu) - mu).sum()
    return out, use


def estimate(y):
    s, use = surface(y)
    i, j, k = np.unravel_index(s.argmax(), s.shape)
    line = s.max(axis=(0, 1))
    inside = SHARE[line >= line.max() - chi2.ppf(0.95, 1) / 2]
    gain = 2 * (line.max() - line[0])
    return {"slow": SLOW[i], "fast": FAST[j], "share": float(SHARE[k]), "low": float(inside.min()), "high": float(inside.max()), "gain": float(gain), "p": float(0.5 * chi2.sf(gain, 1)) if gain > 1e-9 else 0.5}, line, use


def simulate(share, slow, fast, reps):
    """Make new histories from the model, starting from each jail's real first months."""
    ks, kf = 0.5 ** (1 / slow), 0.5 ** (1 / fast)
    found = []
    for _ in range(reps):
        y = np.zeros_like(Y)
        y[:, :WARM] = Y[:, :WARM]
        a = b = np.zeros(len(Y))
        trend = level(Y, 60)
        for d in range(1, DAYS):
            a, b = ks * a + (1 - ks) * y[:, d - 1], kf * b + (1 - kf) * y[:, d - 1]
            if d >= WARM:  # the real slow trend keeps the made-up jails as busy as the real ones
                y[:, d] = rng.poisson(FLOOR + (1 - share) * trend[:, d] + share * b)
        found.append(estimate(y)[0])
    return found


fit, line, use = estimate(Y)
mu = (FLOOR + (1 - fit["share"]) * level(Y, fit["slow"]) + fit["share"] * level(Y, fit["fast"]))
t, m = Y[use], mu[use]
spread = float(((t - m) ** 2 / m).mean())
# Time rescaling: if the model is right, the expected count between attacks follows an exponential curve.
waits = []
for y, u, e in zip(Y, use, mu):
    total = np.cumsum(np.where(u, e, 0))
    hits = np.flatnonzero((y > 0) & u)
    waits += list(np.diff(total[hits] - rng.random(len(hits)) * e[hits]))
ks = kstest(np.array(waits) / np.mean(waits), "expon")
after = {}
for name, y, e in zip(NAMES, Y, mu):
    after[name] = estimate(y[None, :])[0]
print("All six jails:", {k: round(v, 4) for k, v in fit.items()}, "spread", round(spread, 2), "KS", round(ks.statistic, 3), round(ks.pvalue, 3))
for k, v in after.items():
    print(k, {a: round(b, 3) for a, b in v.items()})
checks = []
for share in (0.0, 0.05, 0.10, 0.20):
    got = simulate(share, fit["slow"], fit["fast"], 60)
    s = np.array([g["share"] for g in got])
    cover = np.mean([g["low"] <= share <= g["high"] for g in got])
    checks.append({"planted": share, "found": round(float(s.mean()), 3), "low": round(float(np.percentile(s, 5)), 3), "high": round(float(np.percentile(s, 95)), 3), "covered": round(float(cover), 2), "flagged": round(float(np.mean([g["p"] < 0.05 for g in got])), 2)})
    print(checks[-1])
out = {"jails": NAMES, "attacks": int(Y.sum()), "days": int(use.sum()), "fit": {k: round(v, 4) for k, v in fit.items()}, "spread": round(spread, 2), "ks": [round(float(ks.statistic), 3), round(float(ks.pvalue), 3)],
       "curve": [[round(float(a), 3), round(float(b - line.max()), 2)] for a, b in zip(SHARE, line) if a <= 0.4], "byJail": {k: {a: round(b, 4) for a, b in v.items()} for k, v in after.items()}, "checks": checks}
(ROOT / "data" / "jail-hawkes.json").write_text(json.dumps(out, separators=(",", ":")) + "\n")
