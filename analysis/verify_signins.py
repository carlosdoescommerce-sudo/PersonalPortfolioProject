"""Recount the Sign-in Log Triage alerts. Standard library only."""
import csv
from collections import defaultdict
from datetime import datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
rows = list(csv.DictReader(open(ROOT / "data" / "signin-log.csv")))
failures = [(datetime.fromisoformat(r["time"]), r["account"], r["source_ip"]) for r in rows if r["result"] == "Wrong password"]


def busiest(key, minutes, distinct):
    groups = defaultdict(list)
    for f in failures:
        groups[f[key]].append(f)
    best = {}
    for name, items in groups.items():
        windows = ([b for b in items if a[0] <= b[0] <= a[0] + timedelta(minutes=minutes)] for a in items)
        best[name] = max(len({b[1] for b in w}) if distinct else len(w) for w in windows)
    return dict(sorted(best.items(), key=lambda kv: -kv[1])[:4])


by_account, by_address = busiest(1, 15, False), busiest(2, 60, True)
print(len(rows), "sign-ins,", len(failures), "failures")
print("Most failures on one account in 15 minutes:", by_account)
print("Most accounts from one address in 60 minutes:", by_address)
assert (len(rows), len(failures)) == (266, 98)
assert by_account["j.pike"] == 12 and by_address["203.0.113.44"] == 18
