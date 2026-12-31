"""What do the Army's contract records say about its analyst software and the training for it?

Reads award records saved from the public USAspending.gov API on December 30, 2026 and writes
data/army-contracts.json. The filter is simple on purpose, so anyone can repeat it: an order
counts if its description names Capability Drop 2 or the Army Intelligence Data Platform.

Run:  python3 analysis/army_contracts.py <usaspending.json>
"""
import datetime as dt
import json
import re
import sys
from pathlib import Path

raw = json.loads(Path(sys.argv[1]).read_text())
unique = {a[0] + a[6]: a for group in raw["awards"].values() for a in group}
wanted = re.compile(r"capability drop 2|\bcd2\b|intelligence data platform|\baidp\b", re.I)
orders = []
for number, company, amount, start, _, text, award in sorted(unique.values(), key=lambda a: a[3] or ""):
    if wanted.search(text or ""):
        orders.append({"id": number, "company": company.title().replace("Usg Inc", "USG Inc."), "signed": start, "dollars": round(amount), "training": bool(re.search(r"\btrain|\bcourse", text, re.I)), "url": f"https://www.usaspending.gov/award/{award}/"})
training = [o["signed"] for o in orders if o["training"]]
dates = [dt.date.fromisoformat(d) for d in training]
gap = max(zip(dates, dates[1:]), key=lambda x: x[1] - x[0])
years = {k: {r["time_period"]["fiscal_year"]: round(r["aggregated_amount"] / 1e6, 1) for r in raw["time"][k]["results"] if int(r["time_period"]["fiscal_year"]) <= 2026} for k in ("dcgs", "aidp")}
out = {"source": "USAspending.gov award records, U.S. Department of the Treasury", "pulled": "2026-12-30", "orders": orders, "dollars": sum(o["dollars"] for o in orders), "training": training,
       "gap": {"from": str(gap[0]), "to": str(gap[1]), "months": round((gap[1] - gap[0]).days / 30.44, 1)}, "yearsInMillions": years,
       # One award, read on its own page: https://www.usaspending.gov/award/CONT_AWD_W56KGY26FA004...
       "titan": {"id": "W56KGY26FA004", "signed": "2026-08-31", "advanced": 4, "basic": 4, "obligatedMillions": 115.9, "withOptionsMillions": 127.1, "ends": "2028-01-21", "competed": False}}
(Path(__file__).resolve().parent.parent / "data" / "army-contracts.json").write_text(json.dumps(out, indent=1) + "\n")
print(len(orders), out["dollars"], training, out["gap"], years["dcgs"]["2010"], years["dcgs"]["2026"], years["aidp"]["2025"])
