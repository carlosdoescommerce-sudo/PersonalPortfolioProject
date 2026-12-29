"""Build data/endpoint-log.json: Sysmon style events from eight fictional office PCs.

The DNS events on RR-WS34 are copied from data/dns-lab.pcap, so the endpoint log and the
packet capture describe the same lookups. Nothing here is malware: the log only holds
the kind of lines a sensor would write. Needs: pip install scapy
"""
import base64
import hashlib
import json
import random
from datetime import datetime, timedelta, timezone
from pathlib import Path

from scapy.all import DNS, IP, rdpcap

ROOT = Path(__file__).resolve().parent.parent
rng = random.Random(34)
DAY = datetime(2026, 10, 16)
PCS = {"RR-WS21": "a.reyes", "RR-WS22": "b.lang", "RR-WS24": "d.whitlock", "RR-WS30": "j.pike", "RR-WS34": "n.grady", "RR-WS36": "p.lund", "RR-WS41": "u.keane", "RR-WS45": "v.moss"}
SYS = "C:\\Windows\\System32\\"
PS = SYS + "WindowsPowerShell\\v1.0\\powershell.exe"
EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
OFFICE = "C:\\Program Files\\Microsoft Office\\root\\Office16\\"
AGENT = "C:\\Program Files\\Lakeside Inventory\\InventoryAgent.exe"
SYNC = "C:\\Program Files\\FilesSync\\FilesSync.exe"
events = []
counter = 0
# Sysmon's OriginalFileName comes from inside the program, so renaming the file does not change it.
BUILT_AS = {"powershell.exe": "PowerShell.EXE", "msedge.exe": "msedge.exe", "EXCEL.EXE": "Excel.exe", "WINWORD.EXE": "WinWord.exe", "OUTLOOK.EXE": "Outlook.exe",
            "notepad.exe": "NOTEPAD.EXE", "conhost.exe": "CONHOST.EXE", "explorer.exe": "EXPLORER.EXE"}


def at(h, m, s=0, ms=0):
    return DAY + timedelta(hours=h, minutes=m, seconds=s, milliseconds=ms)


def log(t, host, event, **fields):
    events.append({"time": t.strftime("%Y-%m-%d %H:%M:%S.%f")[:-3], "host": host, "event": event, **fields})


def start(t, host, image, command, parent=None, user=None, pid=None):
    """Record a process start (Sysmon event 1) and return it so children can point to it."""
    global counter
    counter += 1
    proc = {"guid": f"{host[-2:]}-{counter:04d}", "pid": pid or rng.randrange(1200, 15000, 4), "image": image, "original": BUILT_AS.get(image.split("\\")[-1], image.split("\\")[-1]), "command": command, "user": user or PCS[host]}
    log(t, host, 1, **proc, parentGuid=parent["guid"] if parent else None, parentPid=parent["pid"] if parent else None,
        parentImage=parent["image"] if parent else None)
    return proc


def encoded(script):
    return base64.b64encode(script.encode("utf-16-le")).decode()


INVENTORY = encoded("Get-CimInstance Win32_OperatingSystem | Select-Object Version, LastBootUpTime")
STAGE = encoded("& \"$env:APPDATA\\RedRiver\\sync.ps1\" -Install -Decoy \"$env:USERPROFILE\\Files\\Price list.pdf\"")
SCRIPT = "C:\\Users\\n.grady\\AppData\\Roaming\\RedRiver\\sync.ps1"
SHA = hashlib.sha256(b"Red River training case: placeholder for sync.ps1").hexdigest()

for host, user in PCS.items():
    home = f"C:\\Users\\{user}\\"
    boot = at(8, rng.randint(0, 5), rng.randint(0, 59))
    services = start(boot, host, SYS + "services.exe", "services.exe", user="SYSTEM")
    scheduler = start(boot + timedelta(seconds=1), host, SYS + "svchost.exe", "svchost.exe -k netsvcs -p -s Schedule", services, "SYSTEM")
    agent = start(boot + timedelta(seconds=4), host, AGENT, f"\"{AGENT}\" --service", services, "SYSTEM")
    shell = start(boot + timedelta(seconds=40), host, "C:\\Windows\\explorer.exe", "explorer.exe")
    sync = start(boot + timedelta(seconds=52), host, SYNC, f"\"{SYNC}\" /background", shell)
    # The inventory agent runs encoded PowerShell on every PC at 9:00. It is harmless.
    child = start(at(9, 0, rng.randint(0, 40)), host, PS, f"powershell.exe -NoProfile -EncodedCommand {INVENTORY}", agent, "SYSTEM")
    start(at(9, 1, rng.randint(0, 40)), host, SYS + "conhost.exe", "conhost.exe 0xffffffff -ForceV1", child, "SYSTEM")
    start(at(9, 30, rng.randint(0, 50)), host, SYS + "schtasks.exe", "schtasks.exe /Query /FO CSV", agent, "SYSTEM")
    for _ in range(rng.randint(7, 11)):
        t = at(rng.randint(8, 10), rng.randint(8, 55), rng.randint(0, 59))
        image, command = rng.choice([(EDGE, f"\"{EDGE}\""), (OFFICE + "EXCEL.EXE", f"EXCEL.EXE \"{home}Files\\Stock count.xlsx\""), (OFFICE + "OUTLOOK.EXE", "OUTLOOK.EXE"),
                                     (OFFICE + "WINWORD.EXE", f"WINWORD.EXE \"{home}Files\\Route plan.docx\""), (SYS + "notepad.exe", "notepad.exe")])
        opened = start(t, host, image, command, shell)
        if image == EDGE:
            start(t + timedelta(milliseconds=400), host, EDGE, f"\"{EDGE}\" --type=renderer", opened)
    for name in rng.sample(["Schedule.xlsx", "Safety memo.pdf", "Invoice batch.xlsx", "Stock count.xlsx"], 2):
        log(boot + timedelta(minutes=rng.randint(2, 20)), host, 11, guid=sync["guid"], pid=sync["pid"], image=SYNC, target=f"{home}Files\\{name}")
    for name in ("files.redriver.example", "mail.redriver.example"):
        log(at(8, rng.randint(10, 50), rng.randint(0, 59)), host, 22, guid=sync["guid"], pid=sync["pid"], image=SYNC, query=name, status=0)

    if host in ("RR-WS34", "RR-WS45"):  # both people sync the same shared folder
        t = at(8, 6, 31) if host == "RR-WS34" else at(8, 9, 12)
        log(t, host, 11, guid=sync["guid"], pid=sync["pid"], image=SYNC, target=f"{home}Files\\Price list Q4.pdf.lnk")
    if host == "RR-WS34":
        # Windows reuses process numbers. This editor had 6120 first.
        start(at(8, 31, 5), host, SYS + "notepad.exe", "notepad.exe", shell, pid=6120)
        first = start(at(9, 52, 18, 204), host, PS, f"powershell.exe -WindowStyle Hidden -NoProfile -EncodedCommand {STAGE}", shell, pid=6120)
        log(at(9, 52, 21, 87), host, 11, guid=first["guid"], pid=6120, image=PS, target=SCRIPT, sha256=SHA)
        start(at(9, 52, 24, 311), host, SYS + "schtasks.exe", f"schtasks.exe /Create /F /SC MINUTE /MO 30 /ST 10:11 /TN \"RedRiver Sync\" /TR \"powershell.exe -WindowStyle Hidden -File {SCRIPT}\"", first)
        log(at(9, 52, 24, 590), host, 4698, task="\\RedRiver Sync", user=user, command=f"powershell.exe -WindowStyle Hidden -File {SCRIPT}")
        start(at(9, 52, 26, 44), host, EDGE, f"\"{EDGE}\" \"{home}Files\\Price list.pdf\"", first)
        start(at(10, 5, 40), host, OFFICE + "EXCEL.EXE", f"EXCEL.EXE \"{home}Files\\Stock count.xlsx\"", shell, pid=6120)
        task = start(at(10, 11, 2, 118), host, PS, f"powershell.exe -WindowStyle Hidden -File {SCRIPT}", scheduler)
        for p in rdpcap(str(ROOT / "data" / "dns-lab.pcap")):
            if p[DNS].qr == 0 and p[IP].src == "192.0.2.34" and b"sync-cdn.example" in p[DNS].qd[0].qname:
                log(datetime.fromtimestamp(float(p.time), timezone.utc).replace(tzinfo=None), host, 22, guid=task["guid"], pid=task["pid"], image=PS,
                    query=p[DNS].qd[0].qname.decode().rstrip("."), status=0)
        # The PC came off the network at 10:40, so the second run could not reach anything.
        again = start(at(10, 41, 2, 95), host, PS, f"powershell.exe -WindowStyle Hidden -File {SCRIPT}", scheduler)
        for k in range(4):
            log(at(10, 41, 5 + k * 7), host, 22, guid=again["guid"], pid=again["pid"], image=PS, query=f"{k:04d}retry.t.sync-cdn.example", status=9003)

events.sort(key=lambda e: e["time"])
for number, event in enumerate(events, 1):
    event["id"] = f"E{number:04d}"
out = ROOT / "data" / "endpoint-log.json"
out.write_text("[\n" + ",\n".join(json.dumps(e, separators=(",", ":")) for e in events) + "\n]\n")
print(len(events), "events,", out.stat().st_size, "bytes")
