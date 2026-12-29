"""Build data/jail.sqlite, the fictional database behind Jail Records in SQL.

The calls and incident reports are the same rows used by Contact Pattern Analysis
and Jail Incident Rates. The intelligence file is new. Every person is invented.
"""
import csv
import sqlite3
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"
OUT = DATA / "jail.sqlite"
OUT.unlink(missing_ok=True)
db = sqlite3.connect(OUT)
db.executescript("""
CREATE TABLE units (unit TEXT PRIMARY KEY, people INTEGER NOT NULL);
CREATE TABLE people (booking TEXT PRIMARY KEY, name TEXT NOT NULL, unit TEXT NOT NULL REFERENCES units);
CREATE TABLE numbers (number TEXT PRIMARY KEY, note TEXT NOT NULL);
CREATE TABLE calls_raw (call_id TEXT, start TEXT, minutes INTEGER, booking TEXT REFERENCES people, phone TEXT, number TEXT REFERENCES numbers, batch INTEGER);
CREATE TABLE movement (booking TEXT REFERENCES people, left_at TEXT, returned_at TEXT, reason TEXT);
CREATE TABLE reports (report_id TEXT PRIMARY KEY, event_id TEXT, time TEXT, unit TEXT REFERENCES units, type TEXT);
CREATE TABLE intel_entries (entry_id INTEGER PRIMARY KEY, subject TEXT, topic TEXT, facts TEXT, source_grade TEXT, info_grade INTEGER, sensitivity TEXT, entered_on TEXT, last_review TEXT, reviewer TEXT, keep_reason TEXT);
CREATE TABLE intel_shares (share_id INTEGER PRIMARY KEY, entry_id INTEGER REFERENCES intel_entries, shared_on TEXT, recipient TEXT, need_to_know TEXT, right_to_know TEXT);
""")

calls = list(csv.DictReader(open(DATA / "contact-records.csv")))
reports = list(csv.DictReader(open(DATA / "incident-reports.csv")))
db.executemany("INSERT INTO units VALUES (?,?)", [("A", 62), ("B", 58), ("C", 118), ("D", 64), ("E", 34), ("F", 24)])
db.executemany("INSERT INTO people VALUES (?,?,?)", sorted({(c["booking"], c["pin_holder"], c["unit"]) for c in calls}))
notes = {"555-0117": "Attorney office", "555-0125": "Bail bond company", "555-0142": "No registered owner", "555-0163": "Family, listed by two cousins", "555-0188": "Voicemail box"}
db.executemany("INSERT INTO numbers VALUES (?,?)", [(n, notes.get(n, "Family or friend")) for n in sorted({c["number"] for c in calls})])
db.executemany("INSERT INTO calls_raw VALUES (?,?,?,?,?,?,?)", [(c["call_id"], c["start"], int(c["minutes"]), c["booking"], c["phone"], c["number"], int(c["batch"])) for c in calls])
db.executemany("INSERT INTO reports VALUES (?,?,?,?,?)", [(r["report_id"], r["event_id"], r["time"], r["unit"], r["type"]) for r in reports])
db.executemany("INSERT INTO movement VALUES (?,?,?,?)", [
    ("NR-2618", "2026-09-12 18:05:00", "2026-09-12 22:40:00", "Hospital"),
    ("NR-2623", "2026-09-16 08:10:00", "2026-09-16 11:45:00", "Court"),
    ("NR-2618", "2026-09-22 16:20:00", "2026-09-22 21:05:00", "Hospital"),
    ("NR-2601", "2026-09-25 06:00:00", "2026-09-25 07:30:00", "Clinic"),
])
db.executescript("""
-- One row per call, without the attorney's office.
CREATE VIEW calls AS
  SELECT call_id, start, minutes, booking, phone, number
  FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY call_id ORDER BY batch) AS copy FROM calls_raw)
  WHERE copy = 1 AND number <> '555-0117';
-- One row per event, using the first report about it.
CREATE VIEW events AS
  SELECT event_id, time, unit, type
  FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY event_id ORDER BY report_id) AS copy FROM reports)
  WHERE copy = 1;
""")

# subject, topic, facts behind the suspicion, source grade, info grade, sensitivity,
# entered, last review, reviewer, reason to keep
entries = [
    ("Marcus Ellery", "Contraband", "First caller in 9 of 11 paired calls to 555-0142", "B", 2, "Restricted", "2026-10-02", None, None, None),
    ("Joel Varga", "Contraband", "Second caller in 9 of 11 paired calls to 555-0142", "B", 2, "Restricted", "2026-10-02", None, None, None),
    ("Grant Hollis", "Contraband", None, "C", 4, "Restricted", "2026-10-02", None, None, None),
    ("Dale Pruitt", "Religious group", None, "D", 4, "Internal", "2026-09-14", None, None, None),
    ("Subject 105", "Extortion", "Two victims named him in signed statements", "B", 2, "Restricted", "2022-03-08", "2025-02-11", "Sgt. Odom", "New statement in 2025"),
    ("Subject 106", "Fraud", "Three commissary accounts share one deposit card", "A", 1, "Internal", "2024-06-19", "2026-06-02", "Sgt. Odom", "Case still open"),
    ("Subject 107", "Drug sales", "Named by one informant", "C", 3, "Restricted", "2020-05-27", None, None, None),
    ("Subject 108", "Assault", "Seen on camera in two attacks", "A", 1, None, "2025-11-03", None, None, None),
    ("Subject 109", "Drug sales", "Letter with prices found in a cell search", "A", 2, "Restricted", "2021-01-15", "2023-01-10", None, None),
    ("Subject 110", "Escape", "Drawing of the loading dock found in his cell", "A", 2, "Restricted", "2026-08-21", None, None, None),
    ("Subject 111", "Political views", None, "E", 5, "Internal", "2026-07-30", None, None, None),
    ("Subject 112", "Extortion", "Victim statement and matching deposits", "B", 1, "Restricted", "2023-09-05", "2026-01-22", "Lt. Marsh", "Linked to an open case"),
]
db.executemany("INSERT INTO intel_entries (subject,topic,facts,source_grade,info_grade,sensitivity,entered_on,last_review,reviewer,keep_reason) VALUES (?,?,?,?,?,?,?,?,?,?)", entries)
shares = [
    (5, "2025-02-20", "Lake County detectives", "Open extortion case", "Sworn investigator"),
    (6, "2026-06-04", "State fraud unit", "Same card in two counties", "Sworn investigator"),
    (8, "2025-11-05", "Transport unit", "Moving him that week", "Assigned officers"),
    (9, "2023-02-01", "Bail bond company", None, None),
    (10, "2026-08-21", "Shift supervisors", "Escape risk", "Assigned officers"),
    (12, "2026-01-25", "Lake County detectives", None, "Sworn investigator"),
]
db.executemany("INSERT INTO intel_shares (entry_id,shared_on,recipient,need_to_know,right_to_know) VALUES (?,?,?,?,?)", shares)
db.commit()
db.execute("VACUUM")
print(OUT.name, OUT.stat().st_size, "bytes")
