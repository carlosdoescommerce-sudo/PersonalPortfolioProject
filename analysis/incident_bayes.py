"""Jail incident rates, the Bayesian way: one model for all six units and all twelve weeks.

Needs: pip install pymc arviz numpy
Units share information, so a small unit's rate is pulled toward the others by exactly as much as the data supports.
The end result is a decision: where do two extra evening officers do the most good, and how sure is that?
Writes data/incident-bayes.json for the project page.
"""
import csv
import json
import logging
import warnings
from datetime import datetime
from pathlib import Path

import arviz as az
import numpy as np
import pymc as pm

warnings.simplefilter("ignore")
logging.getLogger("pymc").setLevel(logging.ERROR)
ROOT = Path(__file__).resolve().parent.parent
PEOPLE = {"A": 62, "B": 58, "C": 118, "D": 64, "E": 34, "F": 24}
UNITS, FIRST = list(PEOPLE), datetime(2026, 7, 6)
load = np.array([PEOPLE[u] * 7 / 1000 for u in UNITS])[:, None]  # thousands of person-days in a week

seen, all_day, evening = set(), np.zeros((6, 12), int), np.zeros((6, 12), int)
for r in csv.DictReader(open(ROOT / "data" / "incident-reports.csv")):
    if r["event_id"] in seen:
        continue
    seen.add(r["event_id"])
    t = datetime.fromisoformat(r["time"])
    u, w = UNITS.index(r["unit"]), (t - FIRST).days // 7
    all_day[u, w] += 1
    evening[u, w] += 17 <= t.hour < 20
assert all_day.sum() == 91


def model(y, spread_prior=0.5):
    """Counts ~ negative binomial. Log rate = jail level + unit effect + week effect."""
    with pm.Model() as m:
        level = pm.Normal("level", np.log(3), 1)
        spread = pm.HalfNormal("spread", spread_prior)
        weekly = pm.HalfNormal("weekly", 0.3)
        unit = pm.Deterministic("unit", spread * pm.Normal("z", 0, 1, shape=6))
        week = weekly * pm.Normal("zw", 0, 1, shape=12)
        extra = pm.Exponential("extra", 1)  # 0 means the counts vary only by luck
        data = pm.Data("y", y)
        mu = load * pm.math.exp(level + unit[:, None] + week[None, :])
        pm.NegativeBinomial("seen", mu=mu, alpha=1 / (extra + 1e-4), observed=data)
        pm.Deterministic("rate", pm.math.exp(level + unit))
    return m


def sample(m, draws=2000, chains=4, seed=1):
    with m:
        return pm.sample(draws, tune=1500, chains=chains, cores=2, random_seed=seed, target_accept=0.97, progressbar=False)


def summary(fit):
    rate = fit.posterior["rate"].stack(s=("chain", "draw")).values
    jail = (rate * load).sum(axis=0) / load.sum()
    return rate, [{"unit": u, "rate": round(float(rate[i].mean()), 2), "low": round(float(np.percentile(rate[i], 2.5)), 2), "high": round(float(np.percentile(rate[i], 97.5)), 2), "highest": round(float((rate.argmax(axis=0) == i).mean()), 3), "half": round(float((rate[i] > 1.5 * jail).mean()), 3)} for i, u in enumerate(UNITS)]


m = model(all_day)
fit = sample(m)
rate, table = summary(fit)
info = az.summary(fit, var_names=["level", "spread", "weekly", "extra", "unit"], round_to="none")
rcol = next(c for c in info.columns if c.startswith("r_hat"))
ecol = next(c for c in info.columns if c.startswith("ess_bulk"))
health = {"rhat": round(float(info[rcol].astype(float).max()), 3), "ess": int(info[ecol].astype(float).min()), "divergences": int(fit.sample_stats["diverging"].sum()), "draws": int(rate.shape[1])}
print("health", health)
for r in table:
    print(r)

# Does it depend on what was assumed before seeing the data?
prior = {}
for name, p in (("tight", 0.2), ("usual", 0.5), ("wide", 1.5)):
    _, t = summary(sample(model(all_day, p), 1500))
    prior[name] = {"rate": t[4]["rate"], "highest": t[4]["highest"]}
print("prior", prior)

# Can the model make data that looks like the real data?
with m:
    fake = pm.sample_posterior_predictive(fit, random_seed=2, progressbar=False).posterior_predictive["seen"].stack(s=("chain", "draw")).values
checks = {"most in one unit and week": [int(all_day.max()), float((fake.max(axis=(0, 1)) >= all_day.max()).mean())], "unit and weeks with none": [int((all_day == 0).sum()), float(((fake == 0).sum(axis=(0, 1)) >= (all_day == 0).sum()).mean())], "busiest week": [int(all_day.sum(axis=0).max()), float((fake.sum(axis=0).max(axis=0) >= all_day.sum(axis=0).max()).mean())]}
print("checks", checks)

# The decision. The officers work 5 to 8 p.m., so what counts is evening events in the next 12 weeks.
evening_fit = sample(model(evening), seed=3)
er, et = summary(evening_fit)
rng = np.random.default_rng(6)
share = rng.beta(4, 12, er.shape[1])  # an officer is assumed to stop about a quarter of them, give or take
nxt = rng.poisson(er * load * 12)
saved = nxt * share
order = [{"unit": u, "sofar": int(evening[i].sum()), "next": round(float(nxt[i].mean()), 1), "low": int(np.percentile(nxt[i], 2.5)), "high": int(np.percentile(nxt[i], 97.5)), "stopped": round(float(saved[i].mean()), 1), "best": round(float((nxt.argmax(axis=0) == i).mean()), 3)} for i, u in enumerate(UNITS)]
pairs = {}
top2 = np.argsort(-nxt, axis=0)[:2]
for a, b in zip(*np.sort(top2, axis=0)):
    pairs[UNITS[a] + UNITS[b]] = pairs.get(UNITS[a] + UNITS[b], 0) + 1
pairs = sorted(((k, round(v / er.shape[1], 3)) for k, v in pairs.items()), key=lambda kv: -kv[1])[:4]
for r in order:
    print(r)
print("best two", pairs)

# Made-up jails where the true rates are known. Do the 95% ranges hold the truth 95% of the time?
hits = tries = 0
sim = model(all_day)
for k in range(40):
    g = np.random.default_rng(100 + k)
    true = np.exp(np.log(3) + g.normal(0, 0.4, 6))
    y = g.poisson(load * true[:, None] * np.exp(g.normal(0, 0.1, 12))[None, :])
    with sim:
        pm.set_data({"y": y})
    r, t = summary(sample(sim, 500, chains=2, seed=k))
    hits += sum(x["low"] <= v <= x["high"] for x, v in zip(t, true))
    tries += 6
cover = round(hits / tries, 3)
print("coverage", cover, tries)
hist = [[round(float(b), 2) for b in np.histogram(rate[i], bins=np.arange(0, 12.25, 0.25), density=True)[0]] for i in range(6)]
(ROOT / "data" / "incident-bayes.json").write_text(json.dumps({"health": health, "units": table, "prior": prior, "checks": checks, "evening": order, "bestTwo": pairs, "coverage": [cover, tries], "bins": [0, 12, 0.25], "shape": hist}, separators=(",", ":")) + "\n")
