"""Turn the three results files into data/real-attacks.json for the project page.

Usage: python export.py     Reads results-<set>.json from the data folder. Only names and counts are kept, no log content.
"""
import json
import os
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
W = Path(os.environ["REAL_ATTACK_DATA"])
results = {s: json.load(open(W / f"results-{s}.json")) for s in ("practice", "final", "third")}



def techniques(rule):
    """Read from the rule file, so the numbers are the current ones."""
    text = (ROOT / "detections" / "real-attacks" / "round-2" / f"{rule}.yml").read_text(encoding="utf-8")
    return sorted(t.upper() for t in re.findall(r"^- attack\.(t[\d.]+)$", text, re.M))


rules, index = [], {}
for r in results["practice"]["sets"]["round2"]["rows"] + results["final"]["sets"]["round2"]["rows"] + results["third"]["sets"]["round2"]["rows"]:
    if r["rule"] not in index:
        index[r["rule"]] = len(rules)
        rules.append({"file": r["rule"], "title": r["title"], "level": r["level"], "techniques": techniques(r["rule"]), "caught": [0, 0, 0], "normal": 0})
for s, name in enumerate(results):
    for r in results[name]["sets"]["round2"]["rows"]:
        rules[index[r["rule"]]]["caught"][s] = r["recordings"]
        if name == "third":  # the third run covers all seven normal computers
            rules[index[r["rule"]]]["normal"] = r["normal"]

out = {"scores": {}, "noise": {}, "lab": {}, "overlap": {}, "rules": rules, "recordings": []}
for s, (name, res) in enumerate(results.items()):
    n = res["recordings"]
    out["scores"][name] = {"recordings": n, "unusable": len(res["unusable"]), "sets": {
        k: {"any": [v["score"]["medium"]["caught"], n, *v["score"]["medium"]["range"]], "high": [v["score"]["high"]["caught"], n, *v["score"]["high"]["range"]],
            "named": [v["score"]["medium"]["sameTactic"], v["score"]["medium"]["tacticOf"], *v["score"]["medium"]["tacticRange"]]} for k, v in res["sets"].items()}, "compare": res["compare"]}
    out["lab"][name] = {k: v["labNoise"] for k, v in res["sets"].items() if v["labNoise"]}
    got = {k: v["perRecording"] for k, v in res["sets"].items()}
    out["overlap"][name] = {"together": sum(bool(got["round2"].get(r) or got["public"].get(r)) for r in res["names"]), "neither": sum(not (got["round2"].get(r) or got["public"].get(r)) for r in res["names"])}
    for rec in res["names"]:
        out["recordings"].append([s, rec, [index[x] for x in got["round2"].get(rec, [])], int(bool(got["round1"].get(rec))), len(got["public"].get(rec, []))])
for k in ("round1", "round2", "public"):
    out["noise"][k] = dict(zip(results["third"]["machines"], (results["third"]["sets"][k]["score"]["medium"]["noise"][m] for m in results["third"]["machines"])))
    # The third run leaves out rules that reacted to that lab, so the four held-back computers come from the final run.
    out["noise"][k].update({m: results["final"]["sets"][k]["score"]["medium"]["noise"][m] for m in results["final"]["machines"]})
    out["noise"][k].update({m: results["practice"]["sets"][k]["score"]["medium"]["noise"][m] for m in results["practice"]["machines"]})
for r in rules:  # the same for each rule
    r["normal"] = sum(x["normal"] for s in ("practice", "final") for x in results[s]["sets"]["round2"]["rows"] if x["rule"] == r["file"])
(ROOT / "data" / "real-attacks.json").write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False) + "\n")
print(len(rules), "rules,", len(out["recordings"]), "recordings,", (ROOT / "data" / "real-attacks.json").stat().st_size, "bytes")
