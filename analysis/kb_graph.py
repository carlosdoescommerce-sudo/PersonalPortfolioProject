"""The 5K knowledge base as a knowledge graph with rules it has to pass.

1. Turns the pages and links into RDF, the web standard for linked facts, using schema.org names.
2. Checks it with SHACL, the standard for writing down what good data looks like. One rule
   says that every page giving health advice has to name a source.
3. Asks questions in SPARQL, the query language for graphs.
4. Grades the search with nDCG and tests whether the best method is ahead by more than luck.

Run:  python3 analysis/kb_graph.py      Needs: rdflib, pyshacl, numpy and node
Writes data/knowledge-base.ttl, data/knowledge-base-rules.ttl and data/kb-graph.json
"""
import json
import math
import subprocess
from pathlib import Path

import numpy as np
from pyshacl import validate
from rdflib import RDF, RDFS, Graph, Literal, Namespace, URIRef
from rdflib.namespace import SH, XSD

ROOT = Path(__file__).resolve().parent.parent
data = json.loads((ROOT / "data/knowledge-base.json").read_text(encoding="utf8"))
pages = data["pages"]
SITE = "https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/knowledge-base#"
KB, S = Namespace(SITE), Namespace("https://schema.org/")
# Pages that tell a reader what to do with their body. Chosen by reading them.
HEALTH = {"Common Running Injuries", "Post-Run Recovery", "Sleep and Performance", "Fueling for Running", "Hydration for Runners", "Pre and Post-Run Nutrition", "Rest and Recovery",
          "Core Training for Running", "Mobility and Flexibility", "Strength Training for Runners", "Building Aerobic Endurance"}

g = Graph()
g.bind("kb", KB); g.bind("schema", S)
node = [KB[p["id"].replace("/", "_").replace(".", "-")] for p in pages]
assert len(set(node)) == len(pages), "two pages share a name"
folders = {p["section"]: next((node[i] for i, q in enumerate(pages) if q["section"] == p["section"] and q["title"][:1].isdigit() and q["title"][1:2] == "."), None) for p in pages}
for i, p in enumerate(pages):
    kind = {"home": S.WebSite, "references": S.WebPage}.get(p["section"], S.CollectionPage if node[i] == folders[p["section"]] else S.Article)
    g.add((node[i], RDF.type, kind)); g.add((node[i], S.name, Literal(p["title"])))
    g.add((node[i], S.wordCount, Literal(p["words"], datatype=XSD.integer))); g.add((node[i], KB.sourceCount, Literal(p["sources"], datatype=XSD.integer)))
    if p["title"] in HEALTH:
        g.add((node[i], RDF.type, KB.HealthAdvice))
    if folders[p["section"]] is not None and node[i] != folders[p["section"]]:
        g.add((node[i], S.isPartOf, folders[p["section"]]))
for a, b in data["links"]:
    g.add((node[a], KB.linksTo, node[b]))
g.add((KB.HealthAdvice, RDFS.label, Literal("Page that gives advice about the reader's body")))
g.serialize(ROOT / "data/knowledge-base.ttl", format="turtle")

RULES = """
@prefix sh: <http://www.w3.org/ns/shacl#> .
@prefix schema: <https://schema.org/> .
@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
@prefix kb: <%s> .

kb:NamedRule a sh:NodeShape ; sh:targetClass schema:Article, schema:CollectionPage ;
  sh:property [ sh:path schema:name ; sh:minCount 1 ; sh:maxCount 1 ; sh:message "Every page needs one title" ] .

kb:FiledRule a sh:NodeShape ; sh:targetClass schema:Article ;
  sh:property [ sh:path schema:isPartOf ; sh:minCount 1 ; sh:maxCount 1 ; sh:class schema:CollectionPage ; sh:message "Every article belongs to one section" ] .

kb:FoundRule a sh:NodeShape ; sh:targetClass schema:Article ;
  sh:property [ sh:path [ sh:inversePath kb:linksTo ] ; sh:minCount 3 ; sh:message "Every article needs links from at least three pages" ] .

kb:SectionLinkRule a sh:NodeShape ; sh:targetClass schema:Article ;
  sh:property [ sh:path kb:linksTo ; sh:qualifiedMinCount 1 ; sh:qualifiedValueShape [ sh:class schema:Article ] ; sh:message "Every article links to another article" ] .

kb:SourceRule a sh:NodeShape ; sh:targetClass kb:HealthAdvice ;
  sh:property [ sh:path kb:sourceCount ; sh:minInclusive 1 ; sh:message "Health advice must name a source on the same page" ] .

kb:LengthRule a sh:NodeShape ; sh:targetClass schema:Article ;
  sh:property [ sh:path schema:wordCount ; sh:minInclusive 300 ; sh:message "Every article needs at least 300 words" ] .
""" % SITE
(ROOT / "data/knowledge-base-rules.ttl").write_text(RULES.strip() + "\n")
shapes = Graph().parse(data=RULES, format="turtle")
_, report, _ = validate(g, shacl_graph=shapes, advanced=True)
title = {n: p["title"] for n, p in zip(node, pages)}
checks = {str(m): [] for m in shapes.objects(None, SH.message)}
for r in report.subjects(RDF.type, SH.ValidationResult):
    checks[str(report.value(r, SH.resultMessage))].append(title[report.value(r, SH.focusNode)])

ask = lambda q: [[str(x) if isinstance(x, URIRef) else x.toPython() for x in row] for row in g.query(q, initNs={"kb": KB, "schema": S})]
QUERIES = {
    "Links that go one way only": "SELECT (COUNT(*) AS ?n) WHERE { ?a kb:linksTo ?b . ?a a schema:Article . ?b a schema:Article . FILTER NOT EXISTS { ?b kb:linksTo ?a } }",
    "Health pages with no source, most linked to first": "SELECT ?name (COUNT(?x) AS ?in) WHERE { ?p a kb:HealthAdvice ; schema:name ?name ; kb:sourceCount 0 . ?x kb:linksTo ?p } GROUP BY ?name ORDER BY DESC(?in) ?name",
    "Articles that link to a sourced health page": "SELECT (COUNT(DISTINCT ?a) AS ?n) WHERE { ?a a schema:Article ; kb:linksTo ?h . ?h a kb:HealthAdvice ; kb:sourceCount ?c . FILTER(?c > 0) }",
}
answers = {k: ask(q) for k, q in QUERIES.items()}

# ---- Search quality ----
script = "const K=require('./js/kb-search.js'),d=require('./data/knowledge-base.json');const r=K.prepare(d.pages);console.log(JSON.stringify(Object.fromEntries(Object.keys(K.WAYS).map(w=>[w,K.QUESTIONS.map(([q,a])=>[K.search(r,d.pages,q,w).map(x=>x.i),a])]))))"
runs = json.loads(subprocess.run(["node", "-e", script], capture_output=True, text=True, check=True, cwd=ROOT).stdout)


def ndcg(order, right, k=5):
    """1 is a perfect first page of results. Answers lower down count less."""
    got = sum(1 / math.log2(i + 2) for i, x in enumerate(order[:k]) if x in right)
    return got / sum(1 / math.log2(i + 2) for i in range(min(k, len(right))))


scores = {w: np.array([ndcg(o, a) for o, a in v]) for w, v in runs.items()}
rng = np.random.default_rng(5)
best = max(scores, key=lambda w: scores[w].mean())
search = {}
for w, v in scores.items():
    gap = scores[best] - v
    picks = rng.integers(0, len(v), (20000, len(v)))
    signs = rng.choice([-1, 1], (20000, len(v)))
    p = 1.0 if w == best else (1 + (np.abs((signs * gap).mean(1)) >= abs(gap.mean()) - 1e-12).sum()) / 20001
    search[w] = {"ndcg": round(float(v.mean()), 3), "range": [round(float(x), 3) for x in np.percentile(v[picks].mean(1), [2.5, 97.5])], "behind": round(float(gap.mean()), 3), "p": round(float(p), 4)}

out = {"facts": len(g), "checks": {k: {"failed": sorted(v)} for k, v in checks.items()}, "healthPages": len(HEALTH), "articles": sum(1 for _ in g.subjects(RDF.type, S.Article)), "answers": answers, "best": best, "search": search}
(ROOT / "data/kb-graph.json").write_text(json.dumps(out, indent=1) + "\n")
print(json.dumps(out, indent=0)[:3500])
