"""Which way of reading a job description works best? Seven methods, two tests.

Test 1 (hidden tasks): hide eight of a role's own tasks, rebuild the index without them,
and ask which of the 42 roles they came from. Everything is written in NICE's own words.
Test 2 (outside jobs): 22 occupations from the Labor Department's O*NET database, written by
other people in other words. The expected roles were written down before any task was read.

Methods: shared words, TF-IDF, BM25, LSA (patterns of words that appear together), word vectors
(spaCy, trained on web text), and two mixes that add up ranks (reciprocal rank fusion).

Run:  python3 analysis/role_match_methods.py      Needs: numpy, scikit-learn, rank-bm25, spacy, en_core_web_md
"""
import json
import random
import re
from pathlib import Path

import numpy as np
import spacy
from rank_bm25 import BM25Okapi
from scipy.stats import binomtest
from sklearn.decomposition import TruncatedSVD
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.preprocessing import normalize

ROOT = Path(__file__).resolve().parent.parent
nice = json.loads((ROOT / "data/nice-2.2.0.json").read_text(encoding="utf8"))
outside = json.loads((ROOT / "data/role-match-outside.json").read_text(encoding="utf8"))
roles = nice["roles"]
code = [r[0] for r in roles]
nlp = spacy.load("en_core_web_md", disable=["parser", "ner"])
BORING = {"ability", "skill", "knowledge", "perform", "performing", "base", "include", "relate", "appropriate", "require", "requirement", "ensure", "provide", "support", "use"}


def words(text, cache={}):
    """Lowercase base forms: "analyzing" becomes "analyze". Common words are dropped."""
    if text not in cache:
        cache[text] = [t.lemma_.lower() for t in nlp(text) if t.is_alpha and not t.is_stop and len(t) > 2 and t.lemma_.lower() not in BORING]
    return cache[text]


def role_text(role, hidden=frozenset()):
    return [role[1], role[2], *(nice["tasks"].get(i) or nice["skills"][i] for i in role[3] if i not in hidden)]


def vector(tokens, weight):
    rows = [nlp.vocab[t].vector * weight.get(t, 1.0) for t in tokens if nlp.vocab[t].has_vector]
    v = np.sum(rows, 0) if rows else np.zeros(nlp.vocab.vectors_length)
    return v / (np.linalg.norm(v) or 1)


def build(docs):
    bags = [[w for part in d for w in words(part)] for d in docs]
    tfidf = TfidfVectorizer(analyzer=lambda d: d, sublinear_tf=True)
    X = tfidf.fit_transform(bags)
    svd = TruncatedSVD(30, random_state=1).fit(X)
    weight = dict(zip(tfidf.get_feature_names_out(), tfidf.idf_))
    vectors = np.array([vector(b, weight) for b in bags])
    mean = vectors.mean(0)  # what every role has in common is taken out, or all 42 look alike
    return dict(sets=[set(b) for b in bags], tfidf=tfidf, X=X, svd=svd, L=normalize(svd.transform(X)), bm25=BM25Okapi(bags), weight=weight, mean=mean, V=normalize(vectors - mean))


def scores(ix, parts):
    q = [w for p in parts for w in words(p)]
    x = ix["tfidf"].transform([q])
    out = {"Shared words": np.array([len(set(q) & s) for s in ix["sets"]], float), "TF-IDF": (ix["X"] @ x.T).toarray().ravel(), "BM25": np.array(ix["bm25"].get_scores(sorted(set(q)))),
           "LSA": ix["L"] @ normalize(ix["svd"].transform(x)).ravel(), "Word vectors": ix["V"] @ normalize((vector(q, ix["weight"]) - ix["mean"])[None]).ravel()}
    place = {m: np.argsort(np.argsort(-s, kind="stable")) for m, s in out.items()}
    fuse = lambda names: sum(1 / (10 + place[m]) for m in names)
    out["TF-IDF + word vectors"] = fuse(["TF-IDF", "Word vectors"])
    out["TF-IDF + BM25 + LSA + vectors"] = fuse(["TF-IDF", "BM25", "LSA", "Word vectors"])
    return out


full = build([role_text(r) for r in roles])
METHODS = list(scores(full, ["test the security of systems"]))
hidden = {m: [] for m in METHODS}
rng = random.Random(41)
for _ in range(10):
    for at, role in enumerate(roles):
        own = sorted(i for i in role[3] if i.startswith("T"))
        take = rng.sample(own, min(8, len(own)))
        ix = build([role_text(r, frozenset(take) if j == at else frozenset()) for j, r in enumerate(roles)])
        for m, s in scores(ix, [nice["tasks"][i] for i in take]).items():
            hidden[m].append(int((s > s[at]).sum()))
print("hidden tasks done", len(hidden["BM25"]))

jobs, detail = {m: [] for m in METHODS}, []
for soc, job in outside["jobs"].items():
    right = [code.index(c) for c in outside["answers"][soc]]
    s = scores(full, job["tasks"])
    for m in METHODS:
        jobs[m].append(int((s[m] > max(s[m][r] for r in right)).sum()))
    top = np.argsort(-s["TF-IDF"])[:3]
    detail.append({"soc": soc, "title": job["title"], "tasks": len(job["tasks"]), "top": [roles[i][1] for i in top], "place": {m: jobs[m][-1] + 1 for m in METHODS}, "expected": [roles[r][1] for r in right]})

ci = lambda k, n: [round(float(x), 3) for x in binomtest(k, n).proportion_ci(method="wilson")]
table = {}
for m in METHODS:
    h, j = np.array(hidden[m]), np.array(jobs[m])
    table[m] = {"hidden": {"trials": len(h), "first": int((h == 0).sum()), "top3": int((h < 3).sum())}, "outside": {"trials": len(j), "first": int((j == 0).sum()), "top3": int((j < 3).sum()), "range": ci(int((j < 3).sum()), len(j))}}
    print(f"{m:32}", table[m])
# Is the best method ahead of TF-IDF on the outside jobs by more than luck?
best = max(METHODS, key=lambda m: (table[m]["outside"]["top3"], table[m]["outside"]["first"]))
a, b = np.array(jobs[best]) < 3, np.array(jobs["TF-IDF"]) < 3
up, down = int((a & ~b).sum()), int((b & ~a).sum())
p = binomtest(min(up, down), up + down).pvalue if up + down else 1.0
print("best outside:", best, up, down, p)
(ROOT / "data/role-match-methods.json").write_text(json.dumps({"methods": table, "best": best, "gain": up, "loss": down, "p": round(float(p), 3), "jobs": detail}, indent=1, ensure_ascii=False) + "\n", encoding="utf8")
for d in detail:
    print(d["title"], "|", d["place"]["TF-IDF"], d["place"][best], "|", d["top"], "| expected", d["expected"])
