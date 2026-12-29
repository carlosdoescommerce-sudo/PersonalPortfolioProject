"""Measure the structure of the 5K knowledge base from its page and link list.

Reads data/knowledge-base.json (pages, word counts and links) and writes
data/kb-audit.json, which the case study page draws.

Run: python analysis/audit_knowledge_base.py            (check the saved numbers)
     python analysis/audit_knowledge_base.py --write    (save new ones)
"""
import json
import math
import random
import sys
from collections import Counter
from pathlib import Path

import networkx as nx

ROOT = Path(__file__).resolve().parent.parent
data = json.loads((ROOT / "data/knowledge-base.json").read_text(encoding="utf8"))
pages, links = data["pages"], [tuple(x) for x in data["links"]]
home = next(i for i, p in enumerate(pages) if p["section"] == "home")
refs = next(i for i, p in enumerate(pages) if p["section"] == "references")
topics = [i for i in range(len(pages)) if i not in (home, refs)]

G = nx.DiGraph(links)
G.add_nodes_from(range(len(pages)))
clicks = nx.single_source_shortest_path_length(G, home)
inner = G.subgraph(topics)
U = nx.Graph(inner)
folder = {i: pages[i]["section"] for i in topics}


def groups_of(labels):
    out = {}
    for node, label in labels.items():
        out.setdefault(label, set()).add(node)
    return list(out.values())


def adjusted_rand(a, b):
    pairs = lambda c: sum(math.comb(n, 2) for n in c.values())
    both, x, y = pairs(Counter(zip(a, b))), pairs(Counter(a)), pairs(Counter(b))
    expected = x * y / math.comb(len(a), 2)
    return (both - expected) / ((x + y) / 2 - expected)


modularity = nx.community.modularity
found = max((nx.community.louvain_communities(U, seed=s) for s in range(200)), key=lambda c: round(modularity(U, c), 9))
found = sorted((sorted(c) for c in found), key=lambda c: (-len(c), c))
label = {n: k for k, c in enumerate(found) for n in c}

# How good would folders look if pages were dealt into them at random?
rng = random.Random(5)
names, real = [folder[i] for i in topics], modularity(U, groups_of(folder))
shuffled = []
for _ in range(2000):
    rng.shuffle(names)
    shuffled.append(modularity(U, groups_of(dict(zip(topics, names)))))
p_folders = (1 + sum(s >= real for s in shuffled)) / (1 + len(shuffled))

place = nx.kamada_kawai_layout(U)
between = nx.betweenness_centrality(inner)
one_way = sorted((a, b) for a, b in inner.edges if not inner.has_edge(b, a))

result = {
    "pages": len(pages), "topics": len(topics), "words": sum(p["words"] for p in pages),
    "links": len(links), "topicLinks": inner.number_of_edges(), "oneWay": len(one_way),
    "farthest": max(clicks.values()), "reachable": len(clicks),
    "withSources": sum(pages[i]["sources"] > 0 for i in topics),
    "folders": len(set(folder.values())), "folderModularity": round(real, 3), "folderP": round(p_folders, 4),
    "groups": found, "groupModularity": round(modularity(U, found), 3),
    "agreement": round(adjusted_rand([label[i] for i in topics], [folder[i] for i in topics]), 3),
    "betweenness": {str(i): round(v, 4) for i, v in sorted(between.items(), key=lambda x: -x[1])[:5]},
    "layout": {str(i): [round(float(x), 3), round(float(y), 3)] for i, (x, y) in place.items()},
}

path = ROOT / "data/kb-audit.json"
if "--write" in sys.argv:
    path.write_text(json.dumps(result, separators=(",", ":")) + "\n", encoding="utf8")
else:
    saved = json.loads(path.read_text(encoding="utf8"))
    for key in result:
        if key != "layout":
            assert saved[key] == result[key], (key, saved[key], result[key])
print({k: v for k, v in result.items() if k not in ("layout", "groups")})
print("Knowledge base audit: every saved number was reproduced.")
