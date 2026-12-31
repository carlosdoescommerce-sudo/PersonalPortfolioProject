"""Prove things about the readiness checker, instead of trying a few examples.

The three job postings are written out as logic, separately from js/readiness.js. Then Z3, a
solver from Microsoft Research, looks for any person who breaks a rule that should always hold.
"No such person" is a proof for every possible answer, including amounts nobody would think to try.

  1. If the careful reading says you qualify, the generous one must too.
  2. More work, more school or a certificate can never make you look worse.
  3. js/readiness.js gives the same answer as the logic for every combination on a grid.

Run:  python3 analysis/readiness_proofs.py      Needs: z3-solver and node
"""
import itertools
import json
import subprocess
from pathlib import Path

from z3 import And, Bool, If, Int, Not, Real, Solver, sat

ROOT = Path(__file__).resolve().parent.parent
ROLES = {"associate": dict(work=0, masters=0, cert=0), "analyst": dict(work=2, masters=2, cert=1), "senior": dict(work=4, masters=2, cert=1)}
SCHOOL = ["none", "one", "associate", "three", "bachelor", "master"]  # by years: 0 1 2 3 4 4+
FIELD = ["no", "unsure", "yes"]


class Person:
    def __init__(self, tag):
        self.school, self.field, self.cert = Int(f"school{tag}"), Int(f"field{tag}"), Bool(f"cert{tag}")
        self.full, self.part = Real(f"full{tag}"), Real(f"part{tag}")
        self.sane = And(self.school >= 0, self.school <= 5, self.field >= 0, self.field <= 2, self.full >= 0, self.part >= 0)

    def show(self, model):
        n = lambda x: float(model.eval(x, model_completion=True).as_fraction())
        return dict(school=SCHOOL[model.eval(self.school, model_completion=True).as_long()], field=FIELD[model.eval(self.field, model_completion=True).as_long()],
                    certificate="yes" if model.eval(self.cert, model_completion=True) else "no", full=n(self.full), part=n(self.part))


def short(role, p, generous):
    """Years still missing under one reading of the posting."""
    listed = p.field >= (1 if generous else 2)
    years = If(p.school >= 4, 4, p.school)
    # A finished degree in a listed field covers school. Otherwise work can stand in, year for
    # year. In the generous reading a finished degree in another field still counts like three years of college.
    school = If(And(p.school >= 4, listed), 0, 4 - (If(years > 3, 3, years) if generous else 0)) if FIXED else If(p.school >= 4, If(listed, 0, 4), 4 - (p.school if generous else 0))
    masters = If(And(p.school == 5, listed), role["masters"], 0)
    cert = If(p.cert, role["cert"], 0)
    credit = masters + cert if generous else If(masters > cert, masters, cert)
    work = If(role["work"] - credit > 0, role["work"] - credit, 0)
    have = p.full + (p.part if generous else 0)
    gap = school + work - have
    return If(gap > 0, gap, 0)


def find(*claims):
    s = Solver(); s.add(*claims)
    return s.model() if s.check() == sat else None


def prove():
    out = []
    for name, role in ROLES.items():
        p, q = Person("A"), Person("B")
        m = find(p.sane, short(role, p, False) < short(role, p, True))
        out.append((name, "careful never beats generous", None if m is None else [p.show(m)]))
        better = {"more full-time work": And(q.full >= p.full, q.part == p.part, q.school == p.school, q.field == p.field, q.cert == p.cert),
                  "more part-time work": And(q.full == p.full, q.part >= p.part, q.school == p.school, q.field == p.field, q.cert == p.cert),
                  "a certificate": And(q.full == p.full, q.part == p.part, q.school == p.school, q.field == p.field, Not(p.cert), q.cert),
                  "a closer field": And(q.full == p.full, q.part == p.part, q.school == p.school, q.field >= p.field, q.cert == p.cert),
                  "more school": And(q.full == p.full, q.part == p.part, q.school >= p.school, q.field == p.field, q.cert == p.cert)}
        for what, step in better.items():
            for generous in (False, True):
                m = find(p.sane, q.sane, step, short(role, q, generous) > short(role, p, generous))
                out.append((name, f"{what} never hurts, {'generous' if generous else 'careful'}", None if m is None else [p.show(m), q.show(m)]))
    return out


def grid():
    people = [dict(school=s, field=f, certificate=c, full=a, part=b) for s, f, c, a, b in itertools.product(SCHOOL, FIELD, ["yes", "no", "planned"], [0, .5, 1, 2, 3, 4, 6, 8], [0, .5, 1, 2, 4])]
    script = "const R=require('./js/readiness.js');const p=JSON.parse(require('fs').readFileSync(0));console.log(JSON.stringify(Object.keys(R.ROLES).map(k=>p.map(x=>{const c=R.check(R.ROLES[k],x);return [c.careful.short,c.generous.short,c.verdict]}))))"
    js = json.loads(subprocess.run(["node", "-e", script], input=json.dumps(people), capture_output=True, text=True, check=True, cwd=ROOT).stdout)

    def plain(role, p, generous):  # the same logic in ordinary Python, for speed
        years, listed = SCHOOL.index(p["school"]), FIELD.index(p["field"]) >= (1 if generous else 2)
        school = 0 if years >= 4 and listed else 4 - (min(years, 3) if generous else 0)
        masters = role["masters"] if years == 5 and listed else 0
        cert = role["cert"] if p["certificate"] == "yes" else 0
        return max(0, school + max(0, role["work"] - (masters + cert if generous else max(masters, cert))) - p["full"] - (p["part"] if generous else 0))
    different = [(name, p, js[r][i], (plain(role, p, False), plain(role, p, True))) for r, (name, role) in enumerate(ROLES.items()) for i, p in enumerate(people) if [plain(role, p, False), plain(role, p, True)] != js[r][i][:2]]
    return len(people) * len(ROLES), different


if __name__ == "__main__":
    FIXED = False
    before = [x for x in prove() if x[2]]
    print(f"First version: {len(before)} claims broken. For example:", *before[:2], sep="\n  ")
    FIXED = True
    after = prove()
    print(f"Now: {len(after)} claims, {sum(x[2] is not None for x in after)} broken.")
    tried, different = grid()
    print(f"js/readiness.js agrees on {tried - len(different):,} of {tried:,} combinations.", different[:2])
    (ROOT / "data" / "readiness-proofs.json").write_text(json.dumps({"claims": len(after), "brokenBefore": len(before), "brokenNow": sum(x[2] is not None for x in after), "example": before[0][2] if before else None, "exampleClaim": before[0][:2] if before else None, "grid": tried, "agree": tried - len(different)}, indent=1) + "\n")
