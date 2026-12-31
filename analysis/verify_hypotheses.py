"""Rebuild the Competing Hypotheses example as a Bayesian network in pgmpy and compare the answers.

Needs: pip install pgmpy numpy, and Node.js. The network has one node for the true explanation, one for each source
(good or worthless) and one for each item. Exact inference is done by the library, not by my formulas.
"""
import json
import logging
import re
import subprocess
from pathlib import Path

import numpy as np
from pgmpy.factors.discrete import TabularCPD
from pgmpy.inference import VariableElimination
from pgmpy.models import DiscreteBayesianNetwork

logging.disable(logging.WARNING)
ROOT = Path(__file__).resolve().parent.parent
GOOD, SAYS = {3: 0.4 / 0.45, 2: 0.25 / 0.45, 1: 0.1 / 0.45}, {"C": 0.95, "N": 0.5, "I": 0.05}
text = (ROOT / "js" / "hypotheses.js").read_text()
example = json.loads(subprocess.run(["node", "-e", re.search(r"const EXAMPLE = .*?\n};", text, re.S)[0] + "console.log(JSON.stringify(EXAMPLE))"], capture_output=True, text=True, check=True).stdout)


def network(evidence, count):
    names, edges, tables = {}, [], [TabularCPD("H", count, [[1 / count]] * count)]
    for i, e in enumerate(evidence):
        names.setdefault(e.get("source") or f"own{i}", []).append(i)
    for s, items in names.items():
        g = np.mean([GOOD[evidence[i]["trust"]] for i in items])
        tables.append(TabularCPD(f"S{s}", 2, [[1 - g], [g]]))
        for i in items:
            edges += [("H", f"E{i}"), (f"S{s}", f"E{i}")]
            seen = [0.5] * count + [SAYS[m] for m in evidence[i]["marks"]]  # source worthless, then source good
            tables.append(TabularCPD(f"E{i}", 2, [[1 - v for v in seen], seen], evidence=[f"S{s}", "H"], evidence_card=[2, count]))
    m = DiscreteBayesianNetwork(edges)
    m.add_cpds(*tables)
    assert m.check_model()
    return VariableElimination(m), names


entropy = lambda p: float(-(p[p > 0] * np.log2(p[p > 0])).sum())


def answers(evidence, count):
    net, names = network(evidence, count)
    facts = {f"E{i}": 1 for i in range(len(evidence))}
    ask = lambda var, **more: net.query([var], evidence={**facts, **more}, show_progress=False).values
    now, checks = ask("H"), {}
    for s, items in names.items():
        p = ask(f"S{s}")
        checks[items[0]] = entropy(now) - sum(p[k] * entropy(ask("H", **{f"S{s}": k})) for k in (0, 1))
    return now, checks


def browser(evidence, count):
    code = f"const M=require('{ROOT / 'js' / 'ach-math.js'}');const e={json.dumps(evidence)};console.log(JSON.stringify([M.posterior(e,{count}),M.checkFirst(e,{count}).map(c=>[c.items[0],c.gain])]))"
    return json.loads(subprocess.run(["node", "-e", code], capture_output=True, text=True, check=True).stdout)


rng = np.random.default_rng(12)
boards = [(example["evidence"], 4)]
shared = [dict(e) for e in example["evidence"]]
shared[3]["source"] = shared[6]["source"] = "A"
boards.append((shared, 4))
for _ in range(25):
    h = int(rng.integers(2, 6))
    boards.append(([{"trust": int(rng.integers(1, 4)), "marks": rng.choice(list("CNI"), h).tolist(), "source": str(rng.choice(["", "", "A", "B"]))} for _ in range(int(rng.integers(2, 7)))], h))
worst = 0
for evidence, count in boards:
    now, checks = answers(evidence, count)
    mine, gains = browser(evidence, count)
    worst = max(worst, np.abs(now - mine).max(), max(abs(checks[i] - g) for i, g in gains))
print(f"{len(boards)} boards compared. Largest difference: {worst:.1e}")
assert worst < 1e-9
