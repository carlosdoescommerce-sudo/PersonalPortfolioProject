"""Print what a code scanner found, one line each. Reads the standard SARIF files that CodeQL writes.

Usage: python analysis/list_findings.py folder
"""
import json
import pathlib
import sys

total = 0
for path in sorted(pathlib.Path(sys.argv[1]).glob("*.sarif")):
    for run in json.loads(path.read_text(encoding="utf-8"))["runs"]:
        for found in run["results"]:
            place = found["locations"][0]["physicalLocation"]
            line = place.get("region", {}).get("startLine", "?")
            print(f"{found['ruleId']} | {place['artifactLocation']['uri']}:{line} | {found['message']['text'].splitlines()[0]}")
            total += 1
print(total, "findings")
