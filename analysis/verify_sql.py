"""Run the twelve SQL questions in Python's own SQLite and compare key answers. Standard library only."""
import re
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
source = (ROOT / "js" / "sql-cases.js").read_text()
queries = dict(re.findall(r'id: "(\w+)".*?sql: `(.*?)`', source, re.S))
disk = sqlite3.connect(ROOT / "data" / "jail.sqlite")
db = sqlite3.connect(":memory:")
disk.backup(db)

rows = {}
for name, sql in queries.items():
    for statement in filter(str.strip, sql.split(";")):
        rows[name] = db.execute(statement).fetchall()
    print(f"{name:<11}{len(rows[name]):>3} rows")

assert len(queries) == 12
assert rows["duplicates"] == [(369, 358, 11)]
assert rows["shared"][2] == ("555-0142", "No registered owner", 29, 4, 3)
assert len(rows["pairs"]) == 11 and [r[6] for r in rows["away"]] == ["C1085", "C1206"]
assert rows["rates"][0] == ("E", 34, 18, 6.3, 1)
assert sorted({r[0] for r in rows["audit"]}) == [3, 4, 7, 8, 9, 11, 12]
assert "COVERING INDEX calls_by_person" in str(rows["plan"])
assert [r[1] for r in rows["trust"]] == [0, 0, 0, 4, 0, 0, 0, 0]
assert rows["runs"][0] == ("2026-09-10", "2026-09-13", 4)
