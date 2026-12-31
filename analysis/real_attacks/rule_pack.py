"""Which public rules are worth switching on first?

The public Sigma project has 2,340 Windows rules. A small team can't read the alerts from
all of them. This picks a short list one rule at a time: each time the rule that catches the
most attacks nothing else has caught yet, skipping any rule that would break the alert budget.

Chosen on the first two collections only (392 recordings), then scored once on the third
(150 recordings) that the choice never saw. An exact solver (HiGHS, through SciPy)
checks how far the one-at-a-time list is from the best possible list of the same size.

It also scores the opposite plan: switch everything on, then switch off only the rules that
were noisy on seven normal computers.

Usage: REAL_ATTACK_DATA=<folder> python rule_pack.py      Needs: numpy, scipy, and score.py run first
"""
import json
import os
from pathlib import Path

import numpy as np
from scipy.optimize import Bounds, LinearConstraint, milp
from scipy.sparse import lil_matrix
from scipy.stats import binomtest

ROOT = Path(__file__).resolve().parents[2]
W = Path(os.environ["REAL_ATTACK_DATA"])
R = {s: json.loads((W / f"results-{s}.json").read_text()) for s in ("practice", "final", "third")}
LEVELS = {"medium", "high", "critical"}
SIZES = [5, 10, 20, 30, 50]
BUDGET = 25  # alerts across all seven normal computers, for the whole list

rules = {}
for s in ("practice", "final"):  # the noise of each rule on the seven normal computers
    for row in R[s]["sets"]["public"]["rows"]:
        r = rules.setdefault(row["rule"], {"title": row["title"], "level": row["level"], "tags": row["tags"], "noise": 0, "by": {}, "catches": set()})
        r["noise"] += row["normal"]
        r["by"].update(row["byMachine"])
    for rec, fired in R[s]["sets"]["public"]["perRecording"].items():
        for x in fired:
            if x in rules:
                rules[x]["catches"].add((s, rec))
usable = {k: r for k, r in rules.items() if r["level"] in LEVELS and r["catches"]}
train = [(s, n) for s in ("practice", "final") for n in R[s]["names"]]
test = R["third"]["names"]
fired_third = {rec: set(v) for rec, v in R["third"]["sets"]["public"]["perRecording"].items()}
COMPUTERS = sorted({m for r in rules.values() for m in r["by"]})
everything = set().union(*(r["catches"] for r in usable.values()))
strong = {x["rule"] for x in R["third"]["sets"]["public"]["rows"] if x["level"] in LEVELS}
all_third = {rec for rec, v in fired_third.items() if v & strong}


def greedy(size, budget):
    chosen, covered, noise = [], set(), 0
    while len(chosen) < size:
        best = max((k for k in usable if k not in chosen and noise + usable[k]["noise"] <= budget), key=lambda k: (len(usable[k]["catches"] - covered), -usable[k]["noise"], k), default=None)
        if best is None or not usable[best]["catches"] - covered:
            break
        chosen.append(best); covered |= usable[best]["catches"]; noise += usable[best]["noise"]
    return chosen, covered, noise


def best_possible(size, budget):
    """The most recordings any list of this size could catch within the budget, by integer programming."""
    keys = list(usable); recs = sorted(everything); n, m = len(keys), len(recs)
    where = {r: i for i, r in enumerate(recs)}
    A = lil_matrix((m + 2, n + m))
    for i, k in enumerate(keys):
        for r in usable[k]["catches"]:
            A[where[r], i] = 1
        A[m, i] = 1; A[m + 1, i] = usable[k]["noise"]
    for j in range(m):
        A[j, n + j] = -1
    low = np.r_[np.zeros(m), -np.inf, -np.inf]; high = np.r_[np.full(m, np.inf), size, budget]
    res = milp(np.r_[np.zeros(n), -np.ones(m)], constraints=LinearConstraint(A.tocsr(), low, high), integrality=np.r_[np.ones(n), np.zeros(m)], bounds=Bounds(0, 1), options={"time_limit": 60})
    return int(round(-res.fun)), [keys[i] for i in range(n) if res.x[i] > 0.5]


def on_third(chosen):
    return {rec for rec, v in fired_third.items() if v & set(chosen)}


def noisiest_first(size):
    """What many people do: switch on the rules that fired most often."""
    return sorted(usable, key=lambda k: (-len(usable[k]["catches"]), k))[:size]


def keep_quiet(limit):
    """Every medium or higher rule, except the ones that raised more than `limit` alerts on normal computers."""
    loud = {k for k, r in rules.items() if r["noise"] > limit}
    # That count is a best case, because the loud rules were found on these same computers.
    # So also: drop what was loud on six computers and count what is left on the seventh.
    left = {m: sum(r["by"].get(m, 0) for r in rules.values() if r["level"] in LEVELS and sum(v for c, v in r["by"].items() if c != m) <= limit) for m in COMPUTERS}
    return {"unseenComputer": left, "switchedOff": sum(rules[k]["level"] in LEVELS for k in loud), "noise": sum(r["noise"] for k, r in rules.items() if k not in loud and r["level"] in LEVELS),
            "test": sum(bool(v & strong - loud) for v in fired_third.values()), "train": len(set().union(*(r["catches"] for k, r in usable.items() if k not in loud)))}


ci = lambda k, n: [round(float(x), 3) for x in binomtest(k, n).proportion_ci(method="wilson")]
out = {"rulesThatCaughtSomething": len(usable), "trainRecordings": len(train), "trainCaughtByAll": len(everything), "testRecordings": len(test), "testCaughtByAll": len(all_third), "budget": BUDGET, "allNoise": sum(r["noise"] for r in rules.values() if r["level"] in LEVELS), "quiet": {n: keep_quiet(n) for n in (0, 5, 25, 100)}, "sizes": {}, "rules": []}
for size in SIZES:
    chosen, covered, noise = greedy(size, BUDGET)
    top, _ = best_possible(size, BUDGET)
    common = noisiest_first(size)
    caught = on_third(chosen)
    out["sizes"][size] = {"used": len(chosen), "train": len(covered), "bestPossible": top, "noise": noise, "test": len(caught), "range": ci(len(caught), len(test)), "mostFired": {"test": len(on_third(common)), "noise": sum(usable[k]["noise"] for k in common)}}
    print(size, out["sizes"][size])
chosen, covered, noise = greedy(30, BUDGET)
seen = set()
for k in chosen:
    new = usable[k]["catches"] - seen; seen |= usable[k]["catches"]
    third = {rec for rec, v in fired_third.items() if k in v}
    out["rules"].append({"file": k, "title": usable[k]["title"], "level": usable[k]["level"], "techniques": sorted(t[7:].upper() for t in usable[k]["tags"] if t.startswith("attack.t")), "adds": len(new), "third": len(third), "noise": usable[k]["noise"]})
print({k: v for k, v in out.items() if k not in ("rules", "sizes")})
(ROOT / "data" / "rule-pack.json").write_text(json.dumps(out, indent=1) + "\n")
