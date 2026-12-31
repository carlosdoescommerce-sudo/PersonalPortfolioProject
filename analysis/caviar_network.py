"""Project Caviar: a real drug network, rebuilt from police wiretaps, followed over 11 phases.

Needs: pip install rdata kuzu networkx numpy
The networks come from https://github.com/schochastics/networkdata (MIT), which took them from Morselli, Inside Criminal
Networks (2009). People appear only as numbers. Download covert_10.rda and pass its path the first time:
    python caviar_network.py covert_10.rda
That writes data/caviar-links.csv. After that the script runs from the CSV. Results go to data/caviar.json.
"""
import csv
import json
import shutil
import sys
import tempfile
import warnings
from itertools import combinations
from pathlib import Path

import kuzu
import networkx as nx
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
LINKS = ROOT / "data" / "caviar-links.csv"

if len(sys.argv) > 1:
    import rdata
    warnings.simplefilter("ignore")
    graphs = rdata.conversion.convert(rdata.parser.parse_file(sys.argv[1]))["covert_10"]
    rows = []
    for g in graphs:
        title, names, weights = str(g[8][1]["name"][0]), [{".1": 1, ".2": 96}.get(str(x)) or int(str(x)) for x in g[8][2]["name"]], g[8][3]["weight"]
        if title == "CAVIAR_FULL":
            continue
        for a, b, w in zip(g[2], g[3], weights):
            rows.append([int(title[6:]), *sorted((names[int(a)], names[int(b)])), int(w)])
    with open(LINKS, "w", newline="") as f:
        out = csv.writer(f, lineterminator="\n")
        out.writerow(["phase", "a", "b", "calls"])
        out.writerows(sorted(rows))

links = [tuple(map(int, r)) for r in list(csv.reader(open(LINKS)))[1:]]
# In this copy, phase 7 is phase 9 with the names moved around: the same shape and the same call counts. One of them
# has to be a mistake, and there is no way to tell which from here, so neither is used.
seven, nine = nx.Graph(), nx.Graph()
for g, phase in ((seven, 7), (nine, 9)):
    g.add_weighted_edges_from((a, b, w) for q, a, b, w in links if q == phase)
assert nx.is_isomorphic(seven, nine, edge_match=lambda x, y: x["weight"] == y["weight"])
PHASES = [1, 2, 3, 4, 5, 6, 8, 10, 11]
STEPS = list(zip(PHASES, PHASES[1:]))
G = {}
for p in PHASES:
    G[p] = nx.Graph()
    for q, a, b, w in links:
        if q == p and a != b:
            G[p].add_edge(a, b, calls=w + (G[p][a][b]["calls"] if G[p].has_edge(a, b) else 0))
talk = {p: dict(G[p].degree(weight="calls")) for p in PHASES}
between = {p: nx.betweenness_centrality(G[p]) for p in PHASES}
degree = {p: dict(G[p].degree()) for p in PHASES}
total = {p: sum(d["calls"] for *_, d in G[p].edges(data=True)) for p in PHASES}
print({p: (len(G[p]), G[p].number_of_edges(), total[p]) for p in PHASES})


def central(p):
    """Freeman centralization: 1 means everything runs through one person."""
    v = sorted(between[p].values(), reverse=True)
    return sum(v[0] - x for x in v) / (len(v) - 1)


top = lambda score, n: [k for k, _ in sorted(score.items(), key=lambda kv: (-kv[1], kv[0]))[:n]]
phases = [{"phase": p, "people": len(G[p]), "links": G[p].number_of_edges(), "calls": total[p], "central": round(central(p), 3), "top": [[k, round(between[p][k], 3), round(talk[p][k] / total[p], 3)] for k in top(between[p], 4)]} for p in PHASES]
follow = {k: [[round(between[p].get(k, 0), 3), round(talk[p].get(k, 0) / total[p], 3)] for p in PHASES] for k in (1, 3, 12, 76, 87, 82, 41, 14)}
for r in phases:
    print(r)


# Choosing five phones. What share of the next phase's calls would touch at least one of them?
def heard(p, watch):
    return sum(d["calls"] for a, b, d in G[p].edges(data=True) if a in watch or b in watch) / total[p]


def best(p, n):
    """The best possible five, found by adding the most useful phone each time."""
    watch = set()
    for _ in range(n):
        watch.add(max((k for k in G[p] if k not in watch), key=lambda k: (heard(p, watch | {k}), -k)))
    return heard(p, watch)


def recent(p, table):
    """Adds up the last two phases, so one quiet phase does not hide somebody."""
    pair = PHASES[max(0, PHASES.index(p) - 1):PHASES.index(p) + 1]
    keys = {k for q in pair for k in table[q]}
    return {k: sum(table[q].get(k, 0) / total[q] for q in pair) for k in keys}


def cover(p):
    """Greedy cover on this phase's own calls: the five that together hear the most, not the five busiest."""
    watch = set()
    while len(watch) < 5:
        watch.add(max((k for k in G[p] if k not in watch), key=lambda k: (heard(p, watch | {k}), -k)))
    return watch


rng = np.random.default_rng(3)
RULES = {
    "Busiest in this phase": lambda p: top(talk[p], 5),
    "Most contacts": lambda p: top(degree[p], 5),
    "Highest betweenness": lambda p: top(between[p], 5),
    "Best five together": cover,
    "Busiest over two phases": lambda p: top(recent(p, talk), 5),
    "The first five, never changed": lambda p: top(talk[1], 5),
}
score = {name: [heard(after, set(rule(now))) for now, after in STEPS] for name, rule in RULES.items()}
chance = [float(np.mean([heard(after, set(rng.choice(list(G[now]), 5, replace=False).tolist())) for _ in range(2000)])) for now, after in STEPS]
ideal = [best(after, 5) for _, after in STEPS]
watch = [{"rule": k, "mean": round(float(np.mean(v)), 3), "worst": round(min(v), 3), "byPhase": [round(x, 3) for x in v]} for k, v in score.items()]
watch += [{"rule": "Any five people", "mean": round(float(np.mean(chance)), 3), "worst": round(min(chance), 3), "byPhase": [round(x, 3) for x in chance]}, {"rule": "Best possible", "mean": round(float(np.mean(ideal)), 3), "worst": round(min(ideal), 3), "byPhase": [round(x, 3) for x in ideal]}]
for r in watch:
    print(r)

# What if a third of the links were never intercepted?
missing = []
for hide in (0.1, 0.2, 0.3, 0.5):
    kept = {"degree": [], "betweenness": []}
    for p in PHASES:
        edges = list(G[p].edges(data=True))
        for _ in range(200):
            H = nx.Graph([edges[i] for i in np.flatnonzero(rng.random(len(edges)) >= hide)])
            for key, real, fn in (("degree", degree[p], lambda g: dict(g.degree())), ("betweenness", between[p], nx.betweenness_centrality)):
                kept[key].append(len(set(top(fn(H), 5)) & set(top(real, 5))) / 5)
    missing.append({"hidden": hide, **{k: round(float(np.mean(v)), 2) for k, v in kept.items()}})
print(missing)

# The same questions in Cypher, on a graph database. The answers must match.
folder = Path(tempfile.mkdtemp())
db = kuzu.Connection(kuzu.Database(str(folder / "graph")))
db.execute("CREATE NODE TABLE Person(id INT64, PRIMARY KEY(id))")
db.execute("CREATE REL TABLE Talked(FROM Person TO Person, phase INT64, calls INT64)")
for k in sorted({k for g in G.values() for k in g}):
    db.execute("CREATE (:Person {id: $k})", {"k": k})
for p in PHASES:
    for a, b, d in G[p].edges(data=True):
        db.execute("MATCH (a:Person {id: $a}), (b:Person {id: $b}) CREATE (a)-[:Talked {phase: $p, calls: $c}]->(b)", {"a": a, "b": b, "p": p, "c": d["calls"]})
QUERIES = {
    "Who talked the most in phase 4?": "MATCH (p:Person)-[t:Talked]-(:Person)\nWHERE t.phase = 4\nRETURN p.id AS person, sum(t.calls) AS calls\nORDER BY calls DESC, person LIMIT 5",
    "Who connects the most pairs that never spoke directly?": "MATCH (a:Person)-[x:Talked]-(m:Person)-[y:Talked]-(b:Person)\nWHERE x.phase = 11 AND y.phase = 11 AND a.id < b.id\n  AND NOT EXISTS { MATCH (a)-[z:Talked]-(b) WHERE z.phase = 11 }\nRETURN m.id AS middle, count(*) AS pairs\nORDER BY pairs DESC, middle LIMIT 5",
    "Who spoke with person 1 in every phase he was heard in?": "MATCH (one:Person {id: 1})-[t:Talked]-(p:Person)\nRETURN p.id AS person, count(DISTINCT t.phase) AS phases\nORDER BY phases DESC, person LIMIT 5",
}
answers = []
for ask, cypher in QUERIES.items():
    r = db.execute(cypher)
    names, rows = r.get_column_names(), []
    while r.has_next():
        rows.append([int(v) for v in r.get_next()])
    answers.append({"ask": ask, "cypher": cypher, "columns": names, "rows": rows})
    print(ask, rows)
shutil.rmtree(folder)
assert [r[0] for r in answers[0]["rows"]] == top(talk[4], 5)
gap = {m: sum(1 for a, b in combinations(sorted(G[11][m]), 2) if not G[11].has_edge(a, b)) for m in G[11]}
assert [tuple(r) for r in answers[1]["rows"]] == [(k, gap[k]) for k in top(gap, 5)]
(ROOT / "data" / "caviar.json").write_text(json.dumps({"people": len({k for g in G.values() for k in g}), "phases": phases, "follow": follow, "watch": watch, "missing": missing, "queries": answers}, separators=(",", ":")) + "\n")
