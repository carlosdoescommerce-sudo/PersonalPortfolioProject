"""Does the KQL engine in js/kql.js give right answers? This writes thousands of random
queries, each one twice: once in KQL and once in SQL. The KQL goes to my engine and the
SQL goes to DuckDB, a real database. Every answer must match, row for row.

Run:  python3 analysis/kql_vs_duckdb.py [how many]      (needs duckdb and node)
"""
import datetime as dt
import json
import random
import re
import subprocess
import sys
import tempfile
from collections import Counter
from pathlib import Path

import duckdb

HERE = Path(__file__).parent
COUNT = int(sys.argv[1]) if len(sys.argv) > 1 else 5000
rng = random.Random(20261230)
START = dt.datetime(2026, 10, 12)
WORDS = ["Ada", "ada", "Backup", "backup-job", "Mail Service", "mail", "north gate", "NORTH", "x-7", "cafe 12", "a.reyes", "reyes", "", "svc_backup", "job 12 done", "webmail", "cafeteria"]
TYPES = {"id": "long", "n": "long", "m": "long", "f": "real", "s": "string", "t": "datetime"}
SQLTYPES = {"long": "BIGINT", "real": "DOUBLE", "string": "VARCHAR", "datetime": "TIMESTAMP"}


def make_table(size, seed):
    r = random.Random(seed)
    return [[i, r.choice([None, *range(-6, 13)]), r.randint(0, 5), r.choice([None, *(x / 4 for x in range(-8, 30))]), r.choice(WORDS),
             (START + dt.timedelta(minutes=r.randint(0, 6 * 1440))).isoformat() + "Z"] for i in range(size)]


tables = {"Left": make_table(60, 1), "Right": make_table(40, 2), "Empty": []}
db = duckdb.connect()
for name, rows in tables.items():
    db.execute(f'CREATE TABLE "{name}" ({", ".join(f"{c} {SQLTYPES[t]}" for c, t in TYPES.items())})')
    if rows:
        db.executemany(f'INSERT INTO "{name}" VALUES (?,?,?,?,?,?)', [[*r[:5], r[5][:-1]] for r in rows])

quote = lambda s: "'" + s.replace("'", "''") + "'"
used = Counter()


def number(cols, depth=0):
    """A number expression, as (KQL, SQL, whole number?)."""
    pick = rng.random()
    names = [c for c, t in cols.items() if t in ("long", "real")]
    if pick < 0.5 and names:
        c = rng.choice(names)
        return c, c, cols[c] == "long"
    if pick < 0.75 or depth > 1:
        n = rng.randint(1, 9)
        return str(n), str(n), True
    (k1, s1, w1), (k2, s2, w2) = number(cols, depth + 1), number(cols, depth + 1)
    op = rng.choice("+-*/%" if w1 and w2 else "+-*")
    used[f"math {op}"] += 1
    if op == "/":  # Kusto cuts the decimals off when both sides are whole numbers. Dividing by zero gives nothing.
        return f"({k1} / {k2})", f"trunc(({s1})::DOUBLE / nullif({s2}, 0))::BIGINT", True
    if op == "%":  # Kusto's remainder is never negative
        return f"({k1} % {k2})", f"((({s1}) % nullif({s2}, 0) + abs({s2})) % abs(nullif({s2}, 0)))", True
    return f"({k1} {op} {k2})", f"({s1} {op} {s2})", w1 and w2


def whole_word(text):
    return "(^|[^a-z0-9])" + re.sub(r"([^a-z0-9 ])", r"\\\1", text) + "([^a-z0-9]|$)"


def test(cols, depth=0):
    """A true-or-false test, as (KQL, SQL). The SQL side is always true or false, never empty."""
    pick = rng.random()
    strings = [c for c, t in cols.items() if t == "string"]
    dates = [c for c, t in cols.items() if t == "datetime"]
    if depth < 2 and pick < 0.3:
        (k1, s1), (k2, s2) = test(cols, depth + 1), test(cols, depth + 1)
        op = rng.choice(["and", "or"])
        used[op] += 1
        return f"({k1} {op} {k2})", f"({s1} {op} {s2})"
    if strings and pick < 0.62:
        c, w = rng.choice(strings), rng.choice(WORDS)
        op = rng.choice(["==", "!=", "=~", "!~", "contains", "!contains", "startswith", "endswith", "contains_cs", "startswith_cs", "has", "!has", "in", "!in", "in~", "has_any", "matches"])
        used[op] += 1
        low, q, lw = f"lower({c})", quote(w), quote(w.lower())
        word = lambda x: "true" if x == "" else f"regexp_matches(lower({c}), {quote(whole_word(x.lower()))})"
        if op == "matches":
            p = rng.choice(["^[a-z]+$", "[0-9]{2}", "(?i)^mail", "e.*s$", "job|gate"])
            return f'{c} matches regex "{p}"', f"regexp_matches({c}, {quote(p)})"
        if op in ("in", "!in", "in~", "has_any"):
            many = rng.sample([x for x in WORDS if x], 3)
            kq = f"{c} {op} ({', '.join(json.dumps(x) for x in many)})"
            if op == "has_any":
                return kq, "(" + " OR ".join(word(x) for x in many) + ")"
            left, items = (low, [quote(x.lower()) for x in many]) if op == "in~" else (c, [quote(x) for x in many])
            return kq, f"({left} {'NOT ' if op[0] == '!' else ''}IN ({', '.join(items)}))"
        sql = {"==": f"{c} = {q}", "!=": f"{c} <> {q}", "=~": f"{low} = {lw}", "!~": f"{low} <> {lw}", "contains": f"contains({low}, {lw})", "!contains": f"NOT contains({low}, {lw})", "startswith": f"starts_with({low}, {lw})",
               "endswith": f"ends_with({low}, {lw})", "contains_cs": f"contains({c}, {q})", "startswith_cs": f"starts_with({c}, {q})", "has": word(w), "!has": f"NOT {word(w)}"}[op]
        return f"{c} {op} {json.dumps(w)}", f"({sql})"
    if dates and pick < 0.74:
        c, d = rng.choice(dates), START + dt.timedelta(hours=rng.randint(0, 140))
        used["dates"] += 1
        if rng.random() < 0.5:
            h = rng.randint(3, 40)
            return f"{c} between (datetime({d:%Y-%m-%d %H:%M}) .. {h}h)", f"({c} BETWEEN TIMESTAMP '{d}' AND TIMESTAMP '{d + dt.timedelta(hours=h)}')"
        op = rng.choice(["<", ">", ">=", "<="])
        return f"{c} {op} datetime({d:%Y-%m-%d %H:%M})", f"({c} {op} TIMESTAMP '{d}')"
    k1, s1, _ = number(cols)
    if pick < 0.82:
        a = rng.randint(-5, 5)
        used["between"] += 1
        return f"{k1} between ({a} .. {a + 6})", f"coalesce({s1} BETWEEN {a} AND {a + 6}, false)"
    if pick < 0.87:
        used["isnull"] += 1
        return f"isnull({k1})", f"({s1} IS NULL)"
    k2, s2, _ = number(cols)
    op = rng.choice(["==", "!=", "<", ">", "<=", ">="])
    used[op] += 1
    if op == "!=":  # empty != 5 is true in Kusto, and empty != empty is not
        return f"{k1} != {k2}", f"(({s1}) IS DISTINCT FROM ({s2}))"
    return f"{k1} {op} {k2}", f"coalesce(({s1}) {'=' if op == '==' else op} ({s2}), false)"


def one_query():
    """Builds the same question in both languages, one step at a time."""
    name = rng.choices(["Left", "Right", "Empty"], [6, 4, 0.4])[0]
    cols = dict(TYPES)
    kql, sql, ordered = name, f'SELECT * FROM "{name}"', None
    fresh = iter(f"c{i}" for i in range(99))
    for _ in range(rng.randint(1, 5)):
        step = rng.choices(["where", "extend", "project", "summarize", "distinct", "join", "union", "top", "project-away", "case", "count"], [5, 3, 2, 3, 1, 2.2, 1, 1, 1, 1.5, 0.3])[0]
        if not cols:
            break
        used[step] += 1
        inner = f"({sql})"
        if step == "where":
            k, s = test(cols)
            kql += f"\n| where {k}"; sql = f"SELECT * FROM {inner} WHERE {s}"
        elif step == "extend":
            k, s, whole = number(cols); c = next(fresh)
            kql += f"\n| extend {c} = {k}"; sql = f"SELECT *, {s} AS {c} FROM {inner}"; cols[c] = "long" if whole else "real"
        elif step == "case":
            (k1, s1), (k2, s2) = test(cols), test(cols); c = next(fresh)
            kql += f'\n| extend {c} = case({k1}, "one", {k2}, "two", "other")'; sql = f"SELECT *, CASE WHEN {s1} THEN 'one' WHEN {s2} THEN 'two' ELSE 'other' END AS {c} FROM {inner}"; cols[c] = "string"
        elif step in ("project", "distinct"):
            keep = rng.sample(list(cols), rng.randint(1, min(4, len(cols))))
            kql += f"\n| {step} {', '.join(keep)}"; sql = f"SELECT {'DISTINCT ' if step == 'distinct' else ''}{', '.join(keep)} FROM {inner}"; cols = {c: cols[c] for c in keep}
        elif step == "project-away":
            if len(cols) < 2: continue
            drop = rng.choice(list(cols))
            kql += f"\n| project-away {drop}"; cols.pop(drop); sql = f"SELECT {', '.join(cols)} FROM {inner}"
        elif step == "count":
            kql += "\n| count"; sql = f"SELECT count(*) AS Count FROM {inner}"; cols = {"Count": "long"}
        elif step == "summarize":
            by = rng.sample(list(cols), rng.randint(0, min(2, len(cols))))
            ks, ss, new, group, gsql = [], [], {}, [], []
            for c in by:
                if cols[c] == "datetime" and rng.random() < 0.7:
                    h = rng.choice([1, 6, 24]); group.append(f"{c} = bin({c}, {h}h)"); gsql.append(f"time_bucket(INTERVAL {h} HOUR, {c}, TIMESTAMP '2000-01-01') AS {c}"); used["bin"] += 1
                else:
                    group.append(c); gsql.append(c)
                new[c] = cols[c]
            for _ in range(rng.randint(1, 3)):
                a, out = rng.choice(["count", "countif", "dcount", "sum", "avg", "min", "max", "sumif", "dcountif"]), next(fresh)
                nums = [c for c, t in cols.items() if t in ("long", "real")]
                if a == "count": k, s, t = "count()", "count(*)", "long"
                elif a == "countif": q = test(cols); k, s, t = f"countif({q[0]})", f"count(*) FILTER ({q[1]})", "long"
                elif a in ("dcount", "dcountif"):
                    c = rng.choice(list(cols)); q = test(cols)
                    k, s, t = (f"dcount({c})", f"count(DISTINCT {c})", "long") if a == "dcount" else (f"dcountif({c}, {q[0]})", f"count(DISTINCT {c}) FILTER ({q[1]})", "long")
                elif not nums: k, s, t = "count()", "count(*)", "long"
                else:
                    c = rng.choice(nums)
                    if a == "sum": k, s, t = f"sum({c})", f"coalesce(sum({c}), 0)", cols[c]
                    elif a == "sumif": q = test(cols); k, s, t = f"sumif({c}, {q[0]})", f"coalesce(sum({c}) FILTER ({q[1]}), 0)", cols[c]
                    elif a == "avg": k, s, t = f"avg({c})", f"avg({c})", "real"
                    else: k, s, t = f"{a}({c})", f"{a}({c})", cols[c]
                used[a] += 1
                ks.append(f"{out} = {k}"); ss.append(f"{s} AS {out}"); new[out] = t
            kql += f"\n| summarize {', '.join(ks)}" + (f" by {', '.join(group)}" if by else "")
            sql = f"SELECT {', '.join(gsql + ss)} FROM {inner}" + (f" GROUP BY {', '.join(str(i + 1) for i in range(len(by)))}" if by else "")
            cols = new
        elif step == "join":
            on = [c for c in ("m", "s", "id", "n") if cols.get(c) == TYPES[c]]
            if not on: continue
            key = rng.choice(on); kind = rng.choice(["inner", "leftouter", "leftanti", "leftsemi", "rightouter", "fullouter", "rightanti", "rightsemi"]); used[f"join {kind}"] += 1
            k, s = test(TYPES); extra = next(fresh)
            right_k = f'Right | where {k} | project {key}, {extra} = id'; right_s = f'(SELECT {key}, id AS {extra} FROM "Right" WHERE {s})'
            kql += f"\n| join kind={kind} ({right_k}) on {key}"
            if kind in ("leftanti", "leftsemi"):
                sql = f"SELECT l.* FROM {inner} l {'ANTI' if kind == 'leftanti' else 'SEMI'} JOIN {right_s} r ON l.{key} = r.{key}"
            elif kind in ("rightanti", "rightsemi"):
                sql = f"SELECT r.* FROM {right_s} r {'ANTI' if kind == 'rightanti' else 'SEMI'} JOIN {inner} l ON l.{key} = r.{key}"; cols = {key: TYPES[key], extra: "long"}
            else:
                word = {"inner": "INNER", "leftouter": "LEFT", "rightouter": "RIGHT", "fullouter": "FULL"}[kind]
                k1 = f"{key}1"
                if k1 in cols: kql = kql.rsplit("\n", 1)[0]; continue
                sql = f"SELECT l.*, r.{key} AS {k1}, r.{extra} FROM {inner} l {word} JOIN {right_s} r ON l.{key} = r.{key}"; cols = {**cols, k1: TYPES[key], extra: "long"}
                if kind != "inner": break  # empty text after an outer join is "" in Kusto and NULL in SQL, so stop here
        elif step == "union":
            same = [c for c in TYPES if cols.get(c) == TYPES[c]]
            if set(same) != set(cols): continue
            pick = list(cols)
            kql += f"\n| union (Right | project {', '.join(pick)})"; sql = f"SELECT {', '.join(pick)} FROM {inner} UNION ALL SELECT {', '.join(pick)} FROM \"Right\""
        elif step == "top":
            if "id" not in cols: continue
            n = rng.randint(1, 12); way = rng.choice(["asc", "desc"]); c = rng.choice([x for x in cols if cols[x] != "string"])
            keys = list(dict.fromkeys([c, "id", *sorted((x for x in cols if x not in (c, "id")), key=lambda x: cols[x] == "string")]))
            empty = "FIRST" if way == "asc" else "LAST"  # where empty values go
            kql += f"\n| top {n} by {', '.join(f'{x} {way}' for x in keys)}"
            sql = f"SELECT * FROM {inner} ORDER BY {', '.join(f'{x} {way} NULLS {empty}' for x in keys)} LIMIT {n}"
    return kql, sql


def tidy(rows):
    """Rows in any order, dates as milliseconds, decimals to 9 places."""
    def cell(v):
        if isinstance(v, dt.datetime): return int((v - dt.datetime(1970, 1, 1)).total_seconds() * 1000)
        if isinstance(v, bool): return v
        if v is None or v == "": return None
        if isinstance(v, (int, float)): return round(float(v), 9) + 0.0
        return v
    return sorted([[cell(v) for v in r] for r in rows], key=lambda r: json.dumps(r))


pairs = [one_query() for _ in range(COUNT)]
with tempfile.TemporaryDirectory() as tmp:
    given, answers = Path(tmp, "in.json"), Path(tmp, "out.json")
    given.write_text(json.dumps({"tables": {n: {"columns": list(TYPES.items()), "rows": r} for n, r in tables.items()}, "queries": [k for k, _ in pairs]}))
    subprocess.run(["node", HERE / "run_kql.js", given, answers], check=True)
    mine = json.loads(answers.read_text())

wrong, rows_checked, longest = [], 0, 0
for (kql, sql), got in zip(pairs, mine):
    want = db.execute(sql).fetchall()
    rows_checked += len(want)
    if isinstance(got, dict) or tidy(got) != tidy(want):
        wrong.append((kql, sql, got if isinstance(got, dict) else tidy(got)[:3], tidy(want)[:3]))
for kql, sql, got, want in wrong[:4]:
    print("---", kql, "\nSQL:", sql, "\nmine:", got, "\nDuckDB:", want)
print(f"{COUNT - len(wrong):,} of {COUNT:,} random queries give the same answer in both. {rows_checked:,} rows compared. {len(used)} kinds of step and test used.")
if not wrong and len(sys.argv) < 2:
    (HERE.parent / "data" / "kql-check.json").write_text(json.dumps({"queries": COUNT, "same": COUNT, "rows": rows_checked, "kinds": len(used), "duckdb": duckdb.__version__}, indent=1) + "\n")
sys.exit(bool(wrong))
