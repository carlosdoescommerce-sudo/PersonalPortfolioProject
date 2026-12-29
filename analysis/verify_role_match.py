"""Score the duty lists again with scikit-learn and compare with the site's own code.

Run: python analysis/verify_role_match.py
"""
import json
import re
import subprocess
from pathlib import Path

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer

ROOT = Path(__file__).resolve().parent.parent
nice = json.loads((ROOT / "data/nice-2.2.0.json").read_text(encoding="utf8"))
source = (ROOT / "js/text-match.js").read_text(encoding="utf8")

# The word list is read from the site. The trimming rules are written again here.
stop = set("".join(re.findall(r'"([^"]*)"', source[source.index("const STOP"):source.index(".split")])).split())
ENDINGS = re.compile(r"(ations|ation|ments|ment|ingly|ings|ing|ities|ity|ies|ied|ers|er|ed|es|s)$")
ROOTS = ("brief", "report", "assess", "evaluat", "investigat", "collect", "monitor", "prepar", "document", "communicat", "coordinat", "identif")


def stem(word):
    if re.match(r"analy[sz]", word):
        return "analy"
    for root in ROOTS:
        if word.startswith(root):
            return root
    ending = ENDINGS.search(word)
    if ending and len(word) - len(ending[0]) >= 4:
        word = word[: ending.start()]
    return re.sub(r"y$", "", word)


def tokens(text):
    words = [w for chunk in re.findall(r"[a-z][a-z-]+", text.lower()) for w in chunk.split("-")]
    return [stem(w) for w in words if len(w) > 2 and w not in stop]


roles = [" . ".join([r[1], r[2], *[nice["tasks"].get(i) or nice["skills"][i] for i in r[3]]]) for r in nice["roles"]]
script = """
const R = require('./js/role-match.js'), d = require('./data/nice-2.2.0.json'), fs = require('fs');
const lists = eval('(' + fs.readFileSync('./js/role-match-app.js', 'utf8').match(/const LISTS = (\\{[\\s\\S]*?\\});/)[1] + ')');
lists.both = [...lists.army, ...lists.corrections];
const index = R.indexRoles(d), out = {};
for (const k in lists) out[k] = [lists[k].join(' . '), R.rank(index, lists[k].join(' . ')).sort((a, b) => a.i - b.i).map(x => x.score)];
console.log(JSON.stringify(out));
"""
site = json.loads(subprocess.run(["node", "-e", script], cwd=ROOT, capture_output=True, text=True, check=True).stdout)

model = TfidfVectorizer(tokenizer=tokens, token_pattern=None, lowercase=False, sublinear_tf=True, smooth_idf=True, norm="l2")
weights = model.fit_transform(roles)
for name, (text, scores) in site.items():
    # Words the framework never uses still count toward the length of the duty list.
    counts = {}
    for t in tokens(text):
        counts[t] = counts.get(t, 0) + 1
    unseen = np.log((len(roles) + 1) / 1) + 1
    idf = {t: model.idf_[i] for t, i in model.vocabulary_.items()}
    size = np.sqrt(sum(((1 + np.log(c)) * idf.get(t, unseen)) ** 2 for t, c in counts.items()))
    query = np.zeros(len(model.vocabulary_))
    for t, c in counts.items():
        if t in model.vocabulary_:
            query[model.vocabulary_[t]] = (1 + np.log(c)) * idf[t] / size
    ours = weights @ query
    assert np.allclose(ours, scores, atol=1e-9), (name, np.abs(ours - scores).max())
    top = [nice["roles"][i][1] for i in np.argsort(-ours)[:3]]
    print(f"{name}: {', '.join(top)}")

test = json.loads((ROOT / "data/role-match-test.json").read_text())["eight"]
assert round(test["tfidf"]["first"] / test["tfidf"]["trials"], 2) == 0.38 and round(test["tfidf"]["top3"] / test["tfidf"]["trials"], 2) == 0.71
print("Role match: scikit-learn agrees on all 42 scores for every list.")
