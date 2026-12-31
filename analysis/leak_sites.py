"""How long do ransomware brands last, and does the total fall when one stops?

Needs: pip install lifelines numpy
Data: posts.json from https://github.com/joshhighet/ransomwatch (public domain), which copied the groups' own leak
sites every day. Pass the path the first time. Only group names and dates are kept, never the victims:
    python leak_sites.py posts.json groups.json

A group that stops appearing has not always stopped. Akira, Qilin, Medusa and INC Ransom all vanish from this archive
while Check Point was still counting their victims, because the tool could no longer read their pages. So silence only
counts as an ending when the site itself went offline too. Otherwise the group is treated as "still going when last seen".
Writes data/leak-site-days.csv and data/leak-site-online.csv, then data/leak-sites.json for the project page.
"""
import csv
import json
import re
import sys
from collections import Counter, defaultdict
from datetime import date, timedelta
from pathlib import Path

import numpy as np
from lifelines import KaplanMeierFitter
from lifelines.statistics import logrank_test

ROOT = Path(__file__).resolve().parent.parent
FILE = ROOT / "data" / "leak-site-days.csv"
ONLINE = ROOT / "data" / "leak-site-online.csv"
LOCAL = re.compile(r"\b(sheriff|police|county|city of|town of|township|village of|municipal|borough)\b", re.I)
if len(sys.argv) > 1:
    posts = json.load(open(sys.argv[1]))
    n = Counter((p["group_name"], p["discovered"][:10]) for p in posts)
    gov = Counter((p["group_name"], p["discovered"][:10]) for p in posts if LOCAL.search(p["post_title"]))
    with open(FILE, "w", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["group", "day", "posts", "local_government"])
        w.writerows([g, d, c, gov[(g, d)]] for (g, d), c in sorted(n.items()))
    with open(ONLINE, "w", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["group", "last_online"])
        for g in sorted(json.load(open(sys.argv[2])), key=lambda g: g["name"]):
            seen = [l["updated"][:10] for l in g["locations"] if l.get("updated")]
            if seen:
                w.writerow([g["name"], max(seen)])

rows = [(r["group"], date.fromisoformat(r["day"]), int(r["posts"]), int(r["local_government"])) for r in csv.DictReader(open(FILE))]
online = {r["group"]: date.fromisoformat(r["last_online"]) for r in csv.DictReader(open(ONLINE))}
START, END = date(2021, 9, 9), max(d for _, d, *_ in rows)  # daily collection began on September 9, 2021
QUIET = 180
rows = [r for r in rows if r[1] >= START]
days, size = defaultdict(list), Counter()
for g, d, c, _ in rows:
    days[g].append(d)
    size[g] += c
groups = []
for g, d in days.items():
    first, last = min(d), max(d)
    # Some sites come back. A group ends at the first silence of 180 days, and later posts are ignored.
    d = sorted(d)
    for a, b in zip(d, d[1:]):
        if (b - a).days > QUIET:
            last = a
            break
    quiet = (END - last).days > QUIET
    ended = quiet and (g not in online or (online[g] - last).days <= QUIET)
    groups.append({"group": g, "posts": size[g], "first": first, "last": last, "ended": ended, "quiet": quiet, "old": first <= START + timedelta(days=7)})
real = [g for g in groups if g["posts"] >= 5]
new = [g for g in real if not g["old"]]
life = np.array([max(1, (g["last"] - g["first"]).days) for g in new])
over = np.array([g["ended"] for g in new])
km = KaplanMeierFitter().fit(life, over)
curve = km.survival_function_["KM_estimate"]
band = km.confidence_interval_
low_col, high_col = band.columns
at = lambda t: round(float(km.predict(t)), 3)
median = float(km.median_survival_time_)
from lifelines.utils import median_survival_times
mr = median_survival_times(km.confidence_interval_)
big = np.array([g["posts"] >= 100 for g in new])
split = logrank_test(life[big], life[~big], over[big], over[~big])
print(len(rows), "rows", len(groups), "groups,", len(real), "with 5 or more posts,", len(new), "first seen after collection began,", int(over.sum()), "ended")
unread = sorted((g["group"] for g in new if g["quiet"] and not g["ended"]), key=str)
print("went quiet but the site stayed up:", len(unread), unread)
print("median life", median, mr.values.tolist(), "alive at 6, 12, 24 months", at(182), at(365), at(730), "big v small p", split.p_value)

# When a big brand stops, does everybody else fill the gap?
total = np.zeros((END - START).days + 1)
by = defaultdict(lambda: np.zeros_like(total))
gov = np.zeros_like(total)
for g, d, c, l in rows:
    i = (d - START).days
    total[i] += c
    by[g][i] += c
    gov[i] += l
exits = []
for g in sorted((x for x in real if x["ended"] and x["posts"] >= 150), key=lambda x: x["last"]):
    i = (g["last"] - START).days
    if i < 90 or i + 90 > len(total):
        continue
    before, after = total[i - 89:i + 1], total[i + 1:i + 91]
    own = by[g["group"]][i - 89:i + 1].sum()
    exits.append({"group": g["group"], "posts": g["posts"], "last": g["last"].isoformat(), "own": int(own), "before": int(before.sum()), "after": int(after.sum()), "others": int(before.sum() - own)})
for e in exits:
    print(e)
change = np.array([e["after"] / e["before"] - 1 for e in exits])
rest = np.array([e["after"] / e["others"] - 1 for e in exits])
rng = np.random.default_rng(1)
boot = [np.median(rng.choice(change, len(change))) for _ in range(5000)]
print("median change in all posts", np.median(change), np.percentile(boot, [2.5, 97.5]), "in everyone else's posts", np.median(rest), "went up in", int((change > 0).sum()), "of", len(change))

royal, black = days["royal"], days["blacksuit"]
quarter = lambda d: f"{d.year} Q{(d.month - 1) // 3 + 1}"
starts = Counter(quarter(g["first"]) for g in new)
gov_year = {y: [int(sum(c for _, d, c, l in rows if d.year == y)), int(sum(l for _, d, c, l in rows if d.year == y))] for y in (2022, 2023, 2024)}
print("royal", min(royal), max(royal), size["royal"], "blacksuit", min(black), max(black), size["blacksuit"], gov_year)
step = [[int(t), round(float(s), 4), round(float(a), 4), round(float(b), 4)] for t, s, a, b in zip(curve.index, curve.values, band[low_col], band[high_col])]
out = {"from": START.isoformat(), "to": END.isoformat(), "posts": int(total.sum()), "groups": len(groups), "studied": len(new), "ended": int(over.sum()), "unread": len(unread), "median": median, "medianRange": [float(x) for x in mr.values.ravel()], "alive": [at(182), at(365), at(730)],
       "bigSmall": round(float(split.p_value), 3), "curve": step, "exits": exits, "change": [round(float(np.median(change)), 3), *np.round(np.percentile(boot, [2.5, 97.5]), 3).tolist(), int((change > 0).sum())], "royal": [min(royal).isoformat(), max(royal).isoformat(), size["royal"]], "blacksuit": [min(black).isoformat(), max(black).isoformat(), size["blacksuit"]],
       "newBrands": round(len([g for g in new if g["first"] >= date(2022, 1, 1) and g["first"] < date(2025, 1, 1)]) / 36, 1), "local": gov_year}
# A median that is never reached is infinite. JSON has no word for that, so it is saved as empty.
finite = lambda v: {k: finite(x) for k, x in v.items()} if isinstance(v, dict) else [finite(x) for x in v] if isinstance(v, (list, tuple)) else None if isinstance(v, float) and v == float("inf") else v
(ROOT / "data" / "leak-sites.json").write_text(json.dumps(finite(out), separators=(",", ":"), allow_nan=False) + "\n")
print("new brands a month", out["newBrands"])
