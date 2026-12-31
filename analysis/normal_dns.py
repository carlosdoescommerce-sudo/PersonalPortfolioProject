"""Summarize the DNS lookups of seven ordinary Windows computers, to see what a tunnel rule would trip over.

Needs: pip install duckdb, and the tables made by analysis/real_attacks (load.py normal). Pass their folder.
Source: https://github.com/NextronSystems/evtx-baseline (Apache 2.0). Writes data/normal-dns.csv, one row per computer
and domain. "carried" is the number of different characters put in front of the domain, which is all a tunnel can use.
"""
import csv
import math
import sys
from collections import Counter, defaultdict
from pathlib import Path

import duckdb

ROOT = Path(__file__).resolve().parent.parent
MACHINES = ["win7-x86", "win10-client", "win2022-evtx", "win11-client", "win11-client-2023", "win2022-ad", "win2022-0-20348-azure"]


def entropy(t):
    return -sum(n / len(t) * math.log2(n / len(t)) for n in Counter(t).values()) if t else 0


rows = []
for m in MACHINES:
    folder = Path(sys.argv[1]) / m / "dns_query"
    if not folder.exists():
        continue
    names = defaultdict(list)
    for (q,) in duckdb.sql(f"SELECT QueryName FROM read_parquet('{folder}/*') WHERE QueryName LIKE '%.%'").fetchall():
        q = q.lower().rstrip(".")
        names[".".join(q.split(".")[-2:])].append(q)
    for d, qs in names.items():
        first = [q.split(".")[0] for q in qs]
        rows.append([m, d, len(qs), len(set(qs)), round(sum(map(len, first)) / len(first), 2), round(sum(map(entropy, first)) / len(first), 3), sum(len(q) - len(d) for q in set(qs)), max(map(len, qs))])
rows.sort(key=lambda r: -r[6])
with open(ROOT / "data" / "normal-dns.csv", "w", newline="") as f:
    w = csv.writer(f, lineterminator="\n")
    w.writerow(["computer", "domain", "lookups", "names", "label", "entropy", "carried", "longest"])
    w.writerows(rows)
print(sum(r[2] for r in rows), "lookups,", len(rows), "computer and domain pairs")
for r in rows[:14]:
    print(r)
print("longest label averages", sorted(rows, key=lambda r: -r[4])[:6])
