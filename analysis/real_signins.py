"""Run the sign-in rules on real password attacks from six services, plus a real SSH server.

Standard library only. Needs two downloads, both pinned:
  spray/     18 files from https://github.com/splunk/attack_data (Apache 2.0), folder T1110.003, renamed <folder>.log
  OpenSSH_2k.log from https://github.com/logpai/loghub, logs of a real server on the internet
Usage: python real_signins.py <spray folder> <OpenSSH_2k.log>
Writes data/real-signins.json for the project page. Addresses and accounts are counted, never published.
"""
import json
import re
import sys
from collections import Counter, defaultdict
from datetime import datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SPRAY, SSH = Path(sys.argv[1]), Path(sys.argv[2])
iso = lambda s: datetime.fromisoformat(re.sub(r"(\.\d{1,6})\d*", r"\1", s).replace("Z", "").split("+")[0])


def azure(d):
    p = d["properties"]
    return iso(p["createdDateTime"]), p["userPrincipalName"].lower(), p["ipAddress"], str(p["status"]["errorCode"]) == "0", p.get("userAgent", "")


def office(d):
    agent = next((x["Value"] for x in d["ExtendedProperties"] if x["Name"] == "UserAgent"), "")
    return iso(d["CreationTime"]), d["UserId"].lower(), d["ClientIP"], d["Operation"] == "UserLoggedIn", agent


def okta(d):
    return iso(d["published"]), d["actor"]["alternateId"].lower(), d["client"]["ipAddress"], d["outcome"]["result"] == "SUCCESS", d["client"]["userAgent"]["rawUserAgent"]


def google(d):
    return iso(d["id"]["time"]), d["actor"]["email"].lower(), d["ipAddress"], d["event"]["name"] == "login_success", ""


def aws(d):
    if d.get("eventName") != "ConsoleLogin":
        return None
    u = d["userIdentity"]
    return iso(d["eventTime"]), (u.get("userName") or u.get("principalId") or "?").lower(), d["sourceIPAddress"], (d.get("responseElements") or {}).get("ConsoleLogin") == "Success", d["userAgent"]


def json_lines(name, read):
    return [r for r in (read(json.loads(x)) for x in (SPRAY / f"{name}.log").read_text().splitlines() if x.strip()) if r]


def windows(name):
    """Domain controller events: 4768/4771 Kerberos, 4776 NTLM, 4625/4624 sign-ins."""
    out = []
    for block in re.split(r"\n(?=\d\d/\d\d/\d{4} \d\d:\d\d:\d\d [AP]M\n)", (SPRAY / f"{name}.log").read_text(errors="replace")):
        code = re.search(r"EventCode=(\d+)", block)
        when = datetime.strptime(block[:22], "%m/%d/%Y %I:%M:%S %p")
        field = lambda k: (re.findall(rf"{k}:\s*([^\s]+)", block) or [""])[-1 if k == "Account Name" and code and code[1] in ("4625", "4624") else 0]
        if not code:
            continue
        c = code[1]
        if c == "4771" or (c == "4768" and field("Result Code") not in ("", "0x0")):
            out.append((when, field("Account Name").lower(), field("Client Address").replace("::ffff:", ""), False, ""))
        elif c == "4776" and field("Error Code") not in ("", "0x0"):
            out.append((when, field("Logon Account").lower(), field("Source Workstation"), False, ""))
        elif c == "4625":
            out.append((when, field("Account Name").lower(), field("Source Network Address"), False, ""))
    return [r for r in out if not r[1].endswith("$")]


def busiest(rows, key, value, minutes):
    """Most different values for one key inside a sliding window."""
    best = 0
    groups = defaultdict(list)
    for r in rows:
        groups[key(r)].append(r)
    for g in groups.values():
        g.sort(key=lambda r: r[0])
        for i, first in enumerate(g):
            end = first[0] + timedelta(minutes=minutes)
            seen = set()
            for r in g[i:]:
                if r[0] > end:
                    break
                seen.add(value(r))
            best = max(best, len(seen))
    return best


def rules(rows):
    bad = [r for r in rows if not r[3]]
    numbered = [(r[0], r[1], r[2], i, r[4]) for i, r in enumerate(bad)]
    return {"account": busiest(numbered, lambda r: r[1], lambda r: r[3], 15), "address": busiest(bad, lambda r: r[2], lambda r: r[1], 60), "anywhere": busiest(bad, lambda r: 0, lambda r: r[1], 1440)}


LIMIT = {"account": 10, "address": 5, "anywhere": 5}
sets = [("Azure AD, one address", "password_spraying_azuread", azure), ("Azure AD, many addresses", "azure_ad_distributed_spray", azure), ("Office 365, one address", "o365_multiple_users_from_ip", office), ("Office 365, many addresses", "o365_distributed_spray", office), ("Okta", "okta_multiple_users_from_ip", okta), ("Google Workspace", "gcp_gws_multiple_login_failure", google), ("AWS console", "aws_mulitple_failed_console_login", aws)]
dc = [("Domain controller, Kerberos, unknown names", "purplesharp_invalid_users_kerberos"), ("Domain controller, Kerberos, real names", "purplesharp_valid_users_kerberos"), ("Domain controller, disabled accounts", "purplesharp_disabled_users_kerberos"), ("Domain controller, NTLM, unknown names", "purplesharp_invalid_users_ntlm"), ("Domain controller, NTLM, real names", "purplesharp_valid_users_ntlm")]
out = {"sets": [], "limits": LIMIT}
for name, file, read in sets + [(n, f, None) for n, f in dc]:
    lines = [x for x in (SPRAY / f"{file}.log").read_text(errors="replace").splitlines() if x.strip()]
    rows = json_lines(file, read) if read else windows(file)
    bad = [r for r in rows if not r[3]]
    span = (max(r[0] for r in rows) - min(r[0] for r in rows)).total_seconds() / 60 if rows else 0
    got = rules(rows)
    out["sets"].append({"name": name, "tries": len(bad), "accounts": len({r[1] for r in bad}), "addresses": len({r[2] for r in bad}), "minutes": round(span, 1), "worked": sum(r[3] for r in rows), "agents": len({r[4] for r in bad}), "most": got, "caught": {k: got[k] >= LIMIT[k] for k in LIMIT}})
    print(out["sets"][-1])

ssh, users, good = [], Counter(), 0
for line in SSH.read_text().splitlines():
    when = datetime.strptime("2017 " + line[:15], "%Y %b %d %H:%M:%S")
    m = re.search(r"Failed password for (?:invalid user )?(.*?) from ([\d.]+) port", line)
    again = re.search(r"message repeated (\d+) times: \[ Failed password for (?:invalid user )?(.*?) from ([\d.]+) port", line)
    if again:
        ssh += [(when, again[2], again[3], False, "")] * int(again[1])
    elif m:
        ssh.append((when, m[1], m[2], False, ""))
    good += "Accepted password" in line
got = rules(ssh)
hit_account = {a for a in {r[1] for r in ssh} if busiest([(r[0], r[1], r[2], i) for i, r in enumerate(ssh) if r[1] == a], lambda r: r[1], lambda r: r[3], 15) >= 10}
by_ip = defaultdict(list)
for r in ssh:
    by_ip[r[2]].append(r)
flag_address = {ip for ip, rows in by_ip.items() if busiest(rows, lambda r: 0, lambda r: r[1], 60) >= 5}
flag_count = {ip for ip, rows in by_ip.items() if len(rows) >= 10}
top = Counter(r[1] for r in ssh).most_common(3)
out["ssh"] = {"lines": len(SSH.read_text().splitlines()), "tries": len(ssh), "hours": round((max(r[0] for r in ssh) - min(r[0] for r in ssh)).total_seconds() / 3600, 1), "accounts": len({r[1] for r in ssh}), "addresses": len(by_ip), "worked": good, "accountAlerts": len(hit_account), "addressAlerts": len(flag_address), "tenTries": len(flag_count), "missed": len(flag_count - flag_address), "root": round(sum(r[1] == "root" for r in ssh) / len(ssh), 3)}
print(out["ssh"], top, sorted(((len(v), len({r[1] for r in v})) for v in by_ip.values()), reverse=True)[:12])
(ROOT / "data" / "real-signins.json").write_text(json.dumps(out, separators=(",", ":")) + "\n")
