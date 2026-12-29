"""Build js/soc-data.js: the four log tables used by the detection lab.

Sign-ins come from data/signin-log.csv and DNS rows from data/dns-lab.pcap, so all three
security projects describe the same fictional incident. Needs: pip install scapy
"""
import csv
import json
import random
from datetime import datetime, timedelta, timezone
from pathlib import Path

from scapy.all import DNS, IP, rdpcap

ROOT = Path(__file__).resolve().parent.parent
rng = random.Random(1114)
BAD = "203.0.113.44"
DOMAIN = "redriver.example"

signins = []
for r in csv.DictReader(open(ROOT / "data" / "signin-log.csv")):
    signins.append([r["time"], f"{r['account']}@{DOMAIN}", r["source_ip"], r["app"], "0" if r["result"] == "Success" else "50126",
                    "multiFactorAuthentication" if r["mfa"] == "Passed" else "singleFactorAuthentication"])
users = sorted({s[1] for s in signins if "svc" not in s[1]})

activity = []


def act(t, user, operation, ip, target, detail=""):
    activity.append([t.strftime("%Y-%m-%d %H:%M:%S"), user, operation, ip, target, detail])


files = ["Schedule.xlsx", "Price list.pdf", "Route plan.docx", "Safety memo.pdf", "Invoice batch.xlsx", "Stock count.xlsx"]
for d in range(5):
    for u in users:
        for _ in range(rng.randint(0, 5)):
            t = datetime(2026, 10, 12) + timedelta(days=d, hours=rng.randint(8, 16), minutes=rng.randint(0, 59), seconds=rng.randint(0, 59))
            act(t, u, rng.choice(["FileDownloaded", "FileAccessed", "FileAccessed", "FileModified"]), "192.0.2.10", rng.choice(files))
# month-end work: a busy but normal download
for k in range(24):
    act(datetime(2026, 10, 14, 15, 5) + timedelta(seconds=k * 21), f"r.simms@{DOMAIN}", "FileDownloaded", "192.0.2.10", f"Statement {k + 1}.pdf")
# a harmless inbox rule
act(datetime(2026, 10, 13, 9, 41), f"p.lund@{DOMAIN}", "New-InboxRule", "192.0.2.10", "Inbox", "MoveToFolder=Newsletters")
# the intruder
act(datetime(2026, 10, 15, 23, 27, 40), f"n.grady@{DOMAIN}", "New-InboxRule", BAD, "Inbox", "ForwardTo=archive@mailbox.example; DeleteMessage=True")
for k in range(31):
    act(datetime(2026, 10, 15, 23, 38, 50) + timedelta(seconds=k * 17), f"n.grady@{DOMAIN}", "FileDownloaded", BAD, "customers.csv" if k == 4 else f"Contract {k + 1}.pdf")
act(datetime(2026, 10, 15, 23, 51, 6), f"n.grady@{DOMAIN}", "FileUploaded", BAD, "Shared/Price list Q4.pdf.lnk")
activity.sort()

dns = []
for p in rdpcap(str(ROOT / "data" / "dns-lab.pcap")):
    if p[DNS].qr == 1:
        q = p[DNS].qd[0]
        dns.append([datetime.fromtimestamp(float(p.time), timezone.utc).strftime("%Y-%m-%d %H:%M:%S"), p[IP].dst, q.qname.decode().rstrip("."),
                    {1: "A", 16: "TXT", 28: "AAAA"}[q.qtype], int(p[DNS].rcode)])

owners = {21: "a.reyes", 22: "b.lang", 24: "d.whitlock", 27: "PRINT01", 30: "j.pike", 34: "n.grady", 36: "p.lund", 41: "u.keane", 45: "v.moss"}
assets = [[f"192.0.2.{n}", f"RR-WS{n}" if o != "PRINT01" else "RR-PRINT01", f"{o}@{DOMAIN}" if o != "PRINT01" else ""] for n, o in owners.items()]

tables = {
    "SigninLogs": (["TimeGenerated", "UserPrincipalName", "IPAddress", "AppDisplayName", "ResultType", "AuthenticationRequirement"], signins),
    "OfficeActivity": (["TimeGenerated", "UserId", "Operation", "ClientIP", "OfficeObjectId", "Parameters"], activity),
    "DnsEvents": (["TimeGenerated", "ClientIP", "Name", "QueryType", "ResultCode"], dns),
    "Assets": (["IPAddress", "HostName", "Owner"], assets),
}
lines = ["// Fictional log tables for the detection lab. Built by analysis/make_soc_tables.py.", "(function (root) {", "  const raw = {"]
for name, (cols, rows) in tables.items():
    lines.append(f"    {name}: {{ columns: {json.dumps(cols)}, rows: [")
    lines += [f"      {json.dumps(r, separators=(',', ':'))}," for r in rows]
    lines.append("    ] },")
lines += ["  };", "  const tables = {};",
          "  Object.entries(raw).forEach(([name, t]) => {",
          "    tables[name] = t.rows.map((r) => Object.fromEntries(t.columns.map((c, i) => [c, c === \"TimeGenerated\" ? new Date(`${r[i].replace(\" \", \"T\")}Z`) : r[i]])));",
          "  });",
          "  if (typeof module !== \"undefined\" && module.exports) module.exports = tables; else root.SOC_TABLES = tables;",
          "})(typeof self !== \"undefined\" ? self : this);", ""]
(ROOT / "js" / "soc-data.js").write_text("\n".join(lines))
print({k: len(v[1]) for k, v in tables.items()})
