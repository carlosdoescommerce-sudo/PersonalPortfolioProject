"""Red River report: the break-in as an Attack Flow file, and which fixes close which routes.

Part 1 writes data/red-river-attack-flow.json in Attack Flow 2.0, the STIX 2.1 format from
MITRE's Center for Threat-Informed Defense, and checks it against their published schema.
It opens in their free Attack Flow Builder.

Part 2 works out every smallest set of fixes that stops the customer list from leaving. It
does it a second way (Z3, a logic solver) so js/attack-paths.js has something to agree with.

Run:  python3 analysis/red_river_flow.py <folder from github.com/center-for-threat-informed-defense/attack-flow>
Needs: jsonschema, referencing, z3-solver
"""
import datetime as dt
import json
import sys
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SPACE = uuid.UUID("6f1d7b1e-3f0a-5c1c-9b7e-2f5b0d0a2000")
MADE = "2026-12-31T00:00:00.000Z"
EXT = "extension-definition--fb9c968a-745b-4ade-9b25-c324172197f4"
CTID = "identity--d673f8cb-c168-42da-8ed4-0cb26725f86c"
sid = lambda kind, name: f"{kind}--{uuid.uuid5(SPACE, kind + name)}"
AUTHOR = sid("identity", "author")


def utc(local):
    """The case is written in the company's local time. The format needs UTC, so US Central (UTC-5 in October) is assumed."""
    return (dt.datetime.fromisoformat(local) + dt.timedelta(hours=5)).strftime("%Y-%m-%dT%H:%M:%S.000Z")


def thing(kind, key, /, **more):
    out = {"type": kind, "spec_version": "2.1", "id": sid(kind, key), "created": MADE, "modified": MADE, "created_by_ref": AUTHOR, **more}
    if kind.startswith("attack-") and kind != "attack-pattern":
        out["extensions"] = {EXT: {"extension_type": "new-sdo"}}
    return out


# key, name, technique, start, end, what happened, assets touched, what it led to
ACTIONS = [
    ("spray", "Password spray", "T1110.003", "2026-10-15T23:06:01", "2026-10-15T23:22:59", "One address, 203.0.113.44, tried 19 accounts.", ["accounts"], ["one-factor"]),
    ("signin", "Sign in with a guessed password", "T1078", "2026-10-15T23:22:59", None, "n.grady's password worked and no second step was asked for.", ["mailbox"], ["inside"]),
    ("forward", "Forward mail to an outside address", "T1114.003", "2026-10-15T23:27:40", None, "A new inbox rule copied mail to archive@mailbox.example and deleted it.", ["mailbox"], []),
    ("download", "Download files from the cloud", "T1530", "2026-10-15T23:38:50", None, "31 files, including customers.csv, in about nine minutes.", ["files", "list"], []),
    ("plant", "Plant a disguised shortcut", "T1080", "2026-10-15T23:51:06", None, "Price list Q4.pdf.lnk uploaded to a shared folder.", ["files"], ["synced"]),
    ("open", "Open the shortcut", "T1204.002", "2026-10-16T09:52:18", None, "n.grady opened it. PowerShell started with no window.", ["pc"], ["task"]),
    ("task", "Create a scheduled task", "T1053.005", "2026-10-16T09:52:24", None, "RedRiver Sync runs a script every 30 minutes.", ["pc"], ["dns"]),
    ("dns", "Send data out in DNS lookups", "T1048.003", "2026-10-16T10:12:00", "2026-10-16T10:27:50", "130 lookups to sync-cdn.example carried 3,880 bytes.", ["list"], []),
]
CONDITIONS = {"one-factor": ("The account has no second sign-in step.", ["signin"]), "inside": ("The attacker can use the mailbox and the shared files.", ["forward", "download", "plant"]),
              "synced": ("The shared folder has copied the shortcut to RR-WS34 and RR-WS45.", ["open"])}
ASSETS = {"accounts": ("19 staff accounts", "The attacker had the list of names. How is not known."), "mailbox": ("n.grady's mailbox", "One password, no second step."),
          "files": ("Shared company files", "Any signed-in user could add any type of file."), "pc": ("RR-WS34", "n.grady's office PC."), "list": ("Customer list", "110 business customers, with regions and credit limits.")}


def ref(name):
    return sid("attack-condition", name) if name in CONDITIONS else sid("attack-action", name)


objects = [
    {"type": "extension-definition", "id": EXT, "spec_version": "2.1", "name": "Attack Flow", "description": "Extends STIX 2.1 with features to create Attack Flows.", "created": "2022-08-02T19:34:35.143Z", "modified": "2022-08-02T19:34:35.143Z",
     "created_by_ref": CTID, "schema": "https://center-for-threat-informed-defense.github.io/attack-flow/stix/attack-flow-schema-2.0.0.json", "version": "2.0.0", "extension_types": ["new-sdo"]},
    {"type": "identity", "spec_version": "2.1", "id": CTID, "created": "2022-08-02T19:34:35.143Z", "modified": "2022-08-02T19:34:35.143Z", "name": "MITRE Center for Threat-Informed Defense", "identity_class": "organization"},
    {"type": "identity", "spec_version": "2.1", "id": AUTHOR, "created": MADE, "modified": MADE, "name": "Carlos Gomez portfolio", "identity_class": "individual"},
    thing("attack-flow", "red-river", name="Red River break-in", description="Fictional case. Times were converted from the company's local time, taken as US Central.", scope="incident", start_refs=[sid("attack-action", "spray")]),
]
for key, name, technique, start, end, text, assets, leads in ACTIONS:
    more = {"effect_refs": [ref(x) for x in leads]} if leads else {}
    if end:
        more["execution_end"] = utc(end)
    objects.append(thing("attack-action", key, name=name, technique_id=technique, description=text, execution_start=utc(start), asset_refs=[sid("attack-asset", a) for a in assets], **more))
for key, (text, then) in CONDITIONS.items():
    objects.append(thing("attack-condition", key, description=text, on_true_refs=[ref(x) for x in then]))
for key, (name, text) in ASSETS.items():
    objects.append(thing("attack-asset", key, name=name, description=text))
bundle = {"type": "bundle", "id": sid("bundle", "red-river"), "objects": objects}

ids = {o["id"] for o in objects}
used = {r for o in objects for k, v in o.items() if k.endswith("_refs") for r in v} | {o["created_by_ref"] for o in objects if "created_by_ref" in o}
assert used <= ids, used - ids

# ---- Check against the official schema ----
if len(sys.argv) > 1:
    from jsonschema import Draft202012Validator
    from referencing import Registry
    from referencing.jsonschema import DRAFT202012
    home = Path(sys.argv[1]) / "stix"
    registry = Registry()
    for f in home.rglob("*.json"):
        body = json.loads(f.read_text())
        if "$id" not in body:
            continue
        names = {body["$id"]}
        if "oasis-open" in f.parts:  # the schemas point to each other by more than one web address
            names |= {f"{web}://raw.githubusercontent.com/oasis-open/cti-stix2-json-schemas/{branch}/schemas/{f.relative_to(home / 'oasis-open').as_posix()}" for web in ("http", "https") for branch in ("master", "stix2.1")}
        for name in names:
            registry = registry.with_resource(name, DRAFT202012.create_resource(body))
    schema = json.loads((home / "attack-flow-schema-2.0.0.json").read_text())
    check = Draft202012Validator(schema, registry=registry)
    mine = [o for o in objects if o["type"].startswith("attack-")]
    problems = [(o["type"], e.message) for o in mine for e in check.iter_errors(o)]
    broken = dict(mine[1]); broken.pop("name")
    assert list(check.iter_errors(broken)), "the check itself is broken: it accepted an action with no name"
    print(f"{len(mine)} Attack Flow objects checked against the official schema, {len(problems)} problems.", *problems[:5])
    assert not problems
(ROOT / "data" / "red-river-attack-flow.json").write_text(json.dumps(bundle, indent=1) + "\n")

# ---- Which fixes close the routes ----
from z3 import And, Bool, Not, Or, Solver, unsat  # noqa: E402

fix = {k: Bool(k) for k in ("mfa", "key", "spray", "device", "files", "apps", "dns", "web")}


def leaves(everything):
    """Can the list leave? Written as one nested sentence, not as a list of routes."""
    guessed = And(Not(fix["mfa"]), Not(fix["key"]), Not(fix["spray"]))
    account = Or(guessed, Not(fix["key"])) if everything else guessed
    planted = And(account, Not(fix["files"]))
    on_pc = And(Or(planted, True) if everything else planted, Not(fix["apps"]))
    out = Or(Not(fix["dns"]), Not(fix["web"])) if everything else Not(fix["dns"])
    return Or(And(account, Not(fix["device"])), And(on_pc, out))


def smallest(everything):
    """Ask the solver for a set of fixes that works, shrink it, forbid it, and ask again until nothing is left."""
    found, blocked = [], []
    while True:
        s = Solver(); s.add(Not(leaves(everything)), *blocked)
        if s.check() == unsat:
            return sorted(found, key=lambda x: (len(x), x))
        on = {k for k, v in fix.items() if s.model().eval(v, model_completion=True)}
        for k in sorted(on):  # drop fixes that are not needed
            t = Solver(); t.add(leaves(everything), *[v if x in on - {k} else Not(v) for x, v in fix.items()])
            if t.check() == unsat:
                on -= {k}
        found.append(sorted(on)); blocked.append(Or(*[Not(fix[k]) for k in on]))


paths = {"thisCase": smallest(False), "everyRoute": smallest(True)}
(ROOT / "data" / "attack-paths.json").write_text(json.dumps(paths, indent=1) + "\n")
print(paths)
