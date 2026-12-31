"""Run the Suricata rules on five captures, and work out how often normal computers would set them off.

Needs Suricata 7 on the path. With a folder of normal logs (see normal_dns.py) and duckdb it also counts false alarms:
    python check_suricata.py [folder]
Writes data/dns-tunnels.json for the project page.
"""
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RULES = ROOT / "detections" / "suricata" / "dns-tunnel.rules"
CONFIG = """%YAML 1.1
---
vars:
  address-groups:
    HOME_NET: "any"
    EXTERNAL_NET: "any"
outputs:
  - fast:
      enabled: yes
      filename: fast.log
app-layer:
  protocols:
    dns:
      udp:
        enabled: yes
        detection-ports:
          dp: 53
"""
CAPTURES = {"dns-lab": "The lab’s own tunnel", "tunnel-txt": "iodine, TXT records", "tunnel-null": "iodine, NULL records", "tunnel-cname": "iodine, CNAME records", "tunnel-short": "iodine, short names"}
old = ROOT / "data" / "dns-tunnels.json"
out = {"captures": [], "normal": json.loads(old.read_text())["normal"] if old.exists() else None}
for name, title in CAPTURES.items():
    with tempfile.TemporaryDirectory() as folder:
        (Path(folder) / "s.yaml").write_text(CONFIG)
        run = subprocess.run(["suricata", "-c", f"{folder}/s.yaml", "-S", str(RULES), "-r", str(ROOT / "data" / f"{name}.pcap"), "-l", folder, "-k", "none"], capture_output=True, text=True)
        assert run.returncode == 0, run.stderr[-500:]
        fired = set(re.findall(r"\[1:(\d+):\d+\]", (Path(folder) / "fast.log").read_text()))
        out["captures"].append({"file": name, "title": title, "long": "9000001" in fired, "raw": "9000002" in fired})
        print(out["captures"][-1])
if len(sys.argv) > 1:
    import duckdb
    machines, lookups, most, raw = 0, 0, 0, 0
    for m in ("win7-x86", "win10-client", "win2022-evtx", "win11-client", "win11-client-2023", "win2022-ad", "win2022-0-20348-azure"):
        f = Path(sys.argv[1]) / m / "dns_query"
        if not f.exists():
            continue
        rows = duckdb.sql(f"SELECT epoch(try_cast(UtcTime AS timestamp)), QueryName FROM read_parquet('{f}/*')").fetchall()
        machines, lookups = machines + 1, lookups + len(rows)
        long = [t for t, q in rows if len(q) > 60]
        most = max(most, max((sum(t <= u <= t + 300 for u in long) for t in long), default=0))
        raw += sum(any(ord(c) > 127 for c in q) for _, q in rows)
        print(m, len(rows), len(long))
    out["normal"] = {"computers": machines, "lookups": lookups, "mostLongInFiveMinutes": most, "rawNames": raw}
    print(out["normal"])
assert all(c["long"] or c["raw"] for c in out["captures"])
old.write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False) + "\n")
