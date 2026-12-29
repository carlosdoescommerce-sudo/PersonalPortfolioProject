"""Score three rule sets on the practice and final recordings, following README.md.

Usage: python score.py practice | final | third      Writes results-<set>.json in the data folder.
"""
import glob
import json
import re
import sys
from math import comb, sqrt
from pathlib import Path

from engine import W, load, run

ROOT = Path(__file__).resolve().parents[2]
TUNED = ["win7-x86", "win10-client", "win2022-evtx"]
HELD = ["win11-client", "win11-client-2023", "win2022-ad", "win2022-0-20348-azure"]
CLEARED = re.compile(r"(event ?log|log)s?\b.*\bclear", re.I)  # step 2 of the plan
TACTICS = {
    "command and control": {"command-and-control"}, "credential access": {"credential-access"}, "collection": {"collection"},
    "defense evasion": {"defense-evasion", "stealth", "defense-impairment"}, "discovery": {"discovery"}, "execution": {"execution"},
    "lateral movement": {"lateral-movement"}, "persistence": {"persistence"}, "privilege escalation": {"privilege-escalation"},
}
SETS = {
    "round1": sorted(glob.glob(str(ROOT / "detections/real-attacks/round-1/*.yml"))),
    "round2": sorted(glob.glob(str(ROOT / "detections/real-attacks/round-2/*.yml"))),
    "older": [str(ROOT / "detections/sigma" / f) for f in ("double-extension-shortcut.yml", "hidden-encoded-powershell.yml", "task-from-user-folder.yml", "task-registered-user-script.yml", "powershell-dns-outside.yml", "any-encoded-powershell.yml")],
    "public": sorted(glob.glob(str(W / "sigma/rules/windows/**/*.yml"), recursive=True)),
}
# ATT&CK 19 renumbered these in April 2026. The folders use the old numbers and the public rules use the new ones.
RENUMBERED = {"t1562": {"t1685", "t1686"}, "t1070.001": {"t1685"}}
MEDIUM, HIGH = {"medium", "high", "critical"}, {"high", "critical"}


def technique(recording):
    """The technique a folder is named after, without the part after the dot, in both numberings."""
    full = recording.split("/")[0].lower()
    main = full.split(".")[0]
    return {main} | RENUMBERED.get(main, set()) | RENUMBERED.get(full, set())


def wilson(k, n, z=1.959964):
    p, d = k / n, 1 + z * z / n
    m, h = (p + z * z / (2 * n)) / d, z * sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return [round(m - h, 4), round(m + h, 4)]


def mcnemar(a, b, recordings):
    """Two-sided exact test on the recordings that only one of the two rule sets caught."""
    x, y = sum(r in a and r not in b for r in recordings), sum(r in b and r not in a for r in recordings)
    n = x + y
    return {"onlyFirst": x, "onlySecond": y, "p": min(1, 2 * sum(comb(n, i) for i in range(min(x, y) + 1)) / 2 ** n) if n else 1}


def main(which):
    log = json.load(open(W / f"load-{which}.json"))
    recordings = sorted({r for _, r, _ in log})
    usable = {r for _, r, n in log if any(k not in ("all", "bad") and not k.startswith("error") for k in n)}
    machines = {"practice": TUNED, "final": HELD, "third": TUNED + HELD}[which]
    out = {"set": which, "recordings": len(recordings), "unusable": sorted(set(recordings) - usable), "machines": machines, "sets": {}}
    caught = {}
    for name, files in SETS.items():
        rules, bad = load(files)
        hits, failed = run(rules, [which] + machines)
        skipped = [r["title"] for r in rules if CLEARED.search(r["title"])]
        lab = [r["title"] for r in rules if which == "third" and sum(k[0] == which for k in hits.get(r["id"], {})) > len(recordings) / 4 and r["title"] not in skipped]
        skipped += lab
        rows, per = [], {}
        for r in rules:
            if r["title"] in skipped:
                continue
            found = hits.get(r["id"], {})
            here = {k[1]: v for k, v in found.items() if k[0] == which}
            noise = {m: sum(v for k, v in found.items() if k[0] == m) for m in machines}
            if here or any(noise.values()):
                rows.append({"rule": Path(r["path"]).stem, "title": r["title"], "level": r["level"], "tags": r["tags"], "recordings": len(here), "normal": sum(noise.values()), "byMachine": noise})
            for rec in here:
                per.setdefault(rec, []).append(r)
        score = {}
        for label, levels in (("medium", MEDIUM), ("high", HIGH)):
            got = {rec for rec, rs in per.items() if any(r["level"] in levels for r in rs)}
            # The stricter score: the rule names the same tactic, or in the third set the same technique, as the folder.
            label_of = {r: (technique(r) if which == "third" else TACTICS.get(r.split("/")[0].replace("_", " ").lower())) for r in recordings}
            tactic, tactical = set(), [r for r in recordings if label_of[r]]
            for rec in tactical:
                named = lambda r: {t.replace("attack.", "").replace("_", "-").split(".")[0] for t in r["tags"]}
                if any(r["level"] in levels and label_of[rec] & named(r) for r in per.get(rec, [])):
                    tactic.add(rec)
            noise = {m: sum(x["byMachine"][m] for x in rows if x["level"] in levels) for m in machines}
            score[label] = {"caught": len(got), "range": wilson(len(got), len(recordings)), "sameTactic": len(tactic), "tacticOf": len(tactical), "tacticRange": wilson(len(tactic), len(tactical)),
                            "noise": noise, "noisyRules": sum(1 for x in rows if x["level"] in levels and x["normal"])}
            caught[name, label] = got
        out["sets"][name] = {"rules": len(rules), "notRun": len(bad) + len(failed), "leftOut": skipped, "labNoise": lab, "score": score, "rows": sorted(rows, key=lambda x: (-x["recordings"], x["rule"])),
                             "perRecording": {k: sorted({Path(r["path"]).stem for r in v if r["level"] in MEDIUM}) for k, v in sorted(per.items())}}
    out["compare"] = {f"{n} {b} vs public {a}": mcnemar(caught[n, b], caught["public", a], recordings) for n in ("round1", "round2") for a, b in (("medium", "medium"), ("high", "medium"))}
    out["names"] = recordings
    out["missed"] = {k[0] + " " + k[1]: sorted(set(recordings) - v) for k, v in caught.items()}
    json.dump(out, open(W / f"results-{which}.json", "w"), indent=1)
    for name, s in out["sets"].items():
        for label, v in s["score"].items():
            print(f"{which:9}{name:7}{label:7} caught {v['caught']}/{len(recordings)} {v['range']}  same tactic {v['sameTactic']}/{v['tacticOf']}  alerts on normal computers {sum(v['noise'].values())} from {v['noisyRules']} rules")
    print(out["compare"])


if __name__ == "__main__":
    main(sys.argv[1])
