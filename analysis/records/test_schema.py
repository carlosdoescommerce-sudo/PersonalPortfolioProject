"""Build the PostgreSQL intelligence file, load the 12 practice entries and then try to break the rules.

Needs a running PostgreSQL 16 and the psql program. Set PGUSER, PGHOST and so on if needed.
Creates and removes a database called intel_test. Writes data/records-schema.json for the project page.
"""
import json
import sqlite3
import subprocess
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
DB = "intel_test"


def psql(sql, db=DB, user=None):
    """Run SQL. Returns the rows as text, or the first error line."""
    start = f"SET SESSION AUTHORIZATION {user};\n" if user else ""
    run = subprocess.run(["psql", "-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-d", db], input=start + sql, capture_output=True, text=True)
    if run.returncode:
        return False, run.stderr.split("ERROR:")[-1].strip().split("\n")[0]
    return True, run.stdout.strip()


def need(sql, **k):
    ok, text = psql(sql, **k)
    assert ok, text
    return text


q = lambda v: "NULL" if v is None else "'" + str(v).replace("'", "''") + "'"
psql(f"DROP DATABASE IF EXISTS {DB}", db="postgres")
for role in ("ana_unit_a", "ben_unit_b", "sgt_odom", "audit_kim", "intel_analyst", "intel_supervisor", "intel_auditor"):
    psql(f"DROP ROLE IF EXISTS {role}", db="postgres")
need(f"CREATE DATABASE {DB}", db="postgres")
need((HERE / "schema.sql").read_text())
need("CREATE ROLE ana_unit_a LOGIN IN ROLE intel_analyst; CREATE ROLE ben_unit_b LOGIN IN ROLE intel_analyst; CREATE ROLE sgt_odom LOGIN IN ROLE intel_supervisor; CREATE ROLE audit_kim LOGIN IN ROLE intel_auditor;")

# 1. The same 12 entries, reviews and shares from data/jail.sqlite, loaded by the supervisor.
old = sqlite3.connect(ROOT / "data" / "jail.sqlite")
old.row_factory = sqlite3.Row
TODAY = "2026-12-01"
entries = []
for e in old.execute("SELECT * FROM intel_entries"):
    e = dict(e)
    ok, why = psql(f"INSERT INTO intel.entry (entry_id, subject, topic, facts, source_grade, info_grade, sensitivity, entered_on) VALUES ({e['entry_id']}, {q(e['subject'])}, {q(e['topic'])}, {q(e['facts'])}, {q(e['source_grade'])}, {e['info_grade']}, {q(e['sensitivity'])}, {q(e['entered_on'])})", user="sgt_odom")
    row = {"id": e["entry_id"], "subject": e["subject"], "topic": e["topic"], "stage": "entry", "ok": ok, "why": "" if ok else why}
    if ok and e["last_review"]:
        ok, why = psql(f"INSERT INTO intel.review (entry_id, reviewed_on, reviewer, keep_reason) VALUES ({e['entry_id']}, {q(e['last_review'])}, {q(e['reviewer'])}, {q(e['keep_reason'])})", user="sgt_odom")
        if not ok:
            row.update(stage="review", ok=False, why=why)
    entries.append(row)
shares = []
kinds = {"ace": "other"}
for s in old.execute("SELECT * FROM intel_shares"):
    name = s["recipient"]
    kind = "other" if "bail" in name.lower() else "law enforcement"
    need(f"INSERT INTO intel.agency (name, kind) VALUES ({q(name)}, '{kind}') ON CONFLICT DO NOTHING")
    ok, why = psql(f"INSERT INTO intel.share (entry_id, agency_id, shared_on, need_to_know, right_to_know) SELECT {s['entry_id']}, agency_id, {q(s['shared_on'])}, {q(s['need_to_know'])}, {q(s['right_to_know'])} FROM intel.agency WHERE name = {q(name)}", user="sgt_odom")
    shares.append({"entry": s["entry_id"], "to": name, "ok": ok, "why": "" if ok else why})
purged = int(need(f"SELECT intel.purge('{TODAY}')", user="sgt_odom"))
left = [int(x) for x in need("SELECT entry_id FROM intel.entry ORDER BY 1").split()]
gone = {r["id"] for r in entries if r["ok"] and r["stage"] == "entry"} - set(left)
for r in entries:
    if r["id"] in gone:
        r.update(ok=False, stage="purge", why="Past five years with no valid review")

# 2. People trying things they should not be able to do.
need("INSERT INTO intel.assignment VALUES (1, 'ana_unit_a', '2099-01-01'), (6, 'ana_unit_a', '2020-01-01')", user="sgt_odom")
tries = []


def attempt(what, user, sql, blocked):
    ok, text = psql(sql, user=user)
    good = blocked(ok, text)
    tries.append({"what": what, "who": user or "database administrator", "result": text if not ok else (text or "No rows"), "held": good})
    print("held  " if good else "FAILED", what, "|", text[:110])


refused = lambda ok, text: not ok
empty = lambda ok, text: ok and text == ""
attempt("Analyst lists the whole file by hand", "ana_unit_a", "SELECT entry_id FROM intel.entry", lambda ok, t: ok and t == "1")
attempt("Analyst reads the facts column directly", "ana_unit_a", "SELECT facts FROM intel.entry", refused)
attempt("Analyst opens an assigned entry with no reason", "ana_unit_a", "SELECT * FROM intel.open_entry(1, '')", refused)
attempt("Analyst opens an entry that belongs to someone else", "ben_unit_b", "SELECT subject FROM intel.open_entry(1, 'Checking a rumor from the unit')", empty)
attempt("Analyst opens an entry after the assignment ended", "ana_unit_a", "SELECT subject FROM intel.open_entry(6, 'Following up on an old case')", empty)
attempt("Analyst adds an entry under another name", "ben_unit_b", "INSERT INTO intel.entry (subject, topic, facts, source_grade, info_grade, sensitivity, entered_by) VALUES ('X', 'Fraud', 'Three accounts share a card', 'B', 2, 'Internal', 'sgt_odom')", refused)
attempt("Analyst shares an entry without a supervisor", "ana_unit_a", "INSERT INTO intel.share (entry_id, agency_id, need_to_know, right_to_know) VALUES (1, 1, 'Joint case', 'Sworn agency')", refused)
attempt("Supervisor blanks out the facts later", "sgt_odom", "UPDATE intel.entry SET facts = '' WHERE entry_id = 1", refused)
attempt("Supervisor turns an entry into a belief", "sgt_odom", "UPDATE intel.entry SET topic = 'Political views' WHERE entry_id = 1", refused)
attempt("Supervisor deletes an entry quietly", "sgt_odom", "DELETE FROM intel.entry WHERE entry_id = 1", refused)
attempt("Auditor reads the intelligence itself", "audit_kim", "SELECT subject FROM intel.entry", refused)
attempt("Supervisor edits the audit log", "sgt_odom", "UPDATE intel.audit SET who = 'nobody'", refused)
attempt("Administrator edits the audit log", None, "UPDATE intel.audit SET who = 'nobody' WHERE seq = 3", refused)
legit = need("SELECT subject FROM intel.open_entry(1, 'Reviewing the paired calls for the sergeant')", user="ana_unit_a")
assert legit == "Marcus Ellery"
lines = int(need("SELECT count(*) FROM intel.audit"))
assert need("SELECT * FROM intel.verify_audit()", user="audit_kim") == ""
attempt("Administrator switches the guard off and rewrites one line", None, "ALTER TABLE intel.audit DISABLE TRIGGER no_change; UPDATE intel.audit SET who = 'nobody' WHERE seq = 3; ALTER TABLE intel.audit ENABLE TRIGGER no_change; SELECT * FROM intel.verify_audit()", lambda ok, t: ok and t.startswith("3|"))
attempt("Administrator removes a line", None, "BEGIN; ALTER TABLE intel.audit DISABLE TRIGGER no_change; UPDATE intel.audit SET who = 'sgt_odom' WHERE seq = 3; DELETE FROM intel.audit WHERE seq = 5; SELECT * FROM intel.verify_audit(); ROLLBACK", lambda ok, t: ok and t.startswith("6|"))
version = need("SHOW server_version", db="postgres").split()[0]
psql(f"DROP DATABASE {DB}", db="postgres")
for role in ("ana_unit_a", "ben_unit_b", "sgt_odom", "audit_kim", "intel_analyst", "intel_supervisor", "intel_auditor"):
    psql(f"DROP ROLE IF EXISTS {role}", db="postgres")
assert [r["id"] for r in entries if r["ok"]] == [1, 2, 5, 6, 10, 12] and sum(x["ok"] for x in shares) == 3, "an entry or share was judged differently"
assert all(t["held"] for t in tries), [t for t in tries if not t["held"]]
for r in entries:
    print(r["id"], r["subject"], "kept" if r["ok"] else f"refused at {r['stage']}: {r['why']}")
for s in shares:
    print("share", s)
out = {"postgres": version, "entries": entries, "shares": shares, "purged": purged, "tries": tries, "auditLines": lines}
(ROOT / "data" / "records-schema.json").write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False) + "\n")
print(f"PostgreSQL {version}: {sum(r['ok'] for r in entries)} of 12 entries kept, {sum(s['ok'] for s in shares)} of {len(shares)} shares allowed, {len(tries)} attempts held")
