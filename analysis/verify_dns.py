"""Recompute the DNS lab numbers with Scapy, separately from the browser parser.

Needs: pip install scapy
"""
import base64
import json
import math
import statistics
import sys
from collections import Counter, defaultdict
from pathlib import Path

from scapy.all import DNS, IP, rdpcap

ROOT = Path(__file__).resolve().parent.parent


def entropy(text):
    counts = Counter(text)
    return -sum(n / len(text) * math.log2(n / len(text)) for n in counts.values()) if text else 0.0


def main():
    packets = rdpcap(str(ROOT / "data" / "dns-lab.pcap"))
    groups = defaultdict(lambda: dict(times=[], names=[], txt=0, nx=0))
    for p in packets:
        dns = p[DNS]
        name = dns.qd[0].qname.decode().rstrip(".")
        base = ".".join(name.split(".")[-2:])
        if dns.qr == 0:
            g = groups[(p[IP].src, base)]
            g["times"].append(float(p.time))
            g["names"].append(name)
            g["txt"] += dns.qd[0].qtype == 16
        else:
            groups[(p[IP].dst, base)]["nx"] += dns.rcode == 3
    rows = []
    for (client, base), g in groups.items():
        labels = [n.split(".")[0] for n in g["names"]]
        gaps = [b - a for a, b in zip(g["times"], g["times"][1:])]
        rows.append(dict(client=client, domain=base, queries=len(labels), unique=len(set(g["names"])),
                         label=round(statistics.mean(map(len, labels)), 2), entropy=round(statistics.mean(map(entropy, labels)), 3),
                         txt=round(g["txt"] / len(labels), 3), nx=round(g["nx"] / len(labels), 3),
                         gap=round(statistics.median(gaps), 2) if gaps else 0))
    rows.sort(key=lambda r: (-r["unique"], r["client"], r["domain"]))
    if "--json" in sys.argv:
        print(json.dumps(rows))
        return
    print(len(packets), "packets")
    for r in rows[:7]:
        print(r)
    parts = {}
    for p in packets:
        name = p[DNS].qd[0].qname.decode()
        if p[DNS].qr == 0 and "sync-cdn" in name:
            label = name.split(".")[0]
            parts[int(label[:4], 16)] = label[4:]
    text = b"".join(base64.b32decode(v.upper() + "=" * (-len(v) % 8)) for _, v in sorted(parts.items()))
    print(len(parts), "chunks,", len(text), "bytes,", text.count(b"\n"), "lines:", text[:90])


if __name__ == "__main__":
    main()
