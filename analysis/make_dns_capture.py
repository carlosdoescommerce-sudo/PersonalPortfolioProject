"""Build data/dns-lab.pcap: 40 minutes of fictional DNS traffic. Seeded, so output never changes.

Needs: pip install scapy
All names use the reserved .example domain and all addresses use documentation ranges (RFC 5737).
"""
import base64
import random
from datetime import datetime, timezone
from pathlib import Path

from scapy.all import DNS, DNSQR, DNSRR, IP, UDP, Ether, wrpcap

rng = random.Random(53)
START = datetime(2026, 10, 16, 10, 0, tzinfo=timezone.utc).timestamp()
RESOLVER = "192.0.2.53"
OUT = Path(__file__).resolve().parent.parent / "data" / "dns-lab.pcap"
packets = []


def lookup(offset, client, name, qtype="A", answers=None, rcode=0):
    """Add one query and its response."""
    host = int(client.split(".")[-1])
    mac = f"02:00:00:00:00:{host:02x}"
    port, ident = rng.randint(49152, 65535), rng.randint(1, 65535)
    query = (Ether(src=mac, dst="02:00:00:00:00:35") / IP(src=client, dst=RESOLVER, id=rng.randint(1, 65535), ttl=128)
             / UDP(sport=port, dport=53) / DNS(id=ident, rd=1, qd=DNSQR(qname=name, qtype=qtype)))
    query.time = START + offset
    records = None
    for rtype, ttl, data in answers or []:
        record = DNSRR(rrname=name, type=rtype, ttl=ttl, rdata=data)
        records = record if records is None else records / record
    dns = DNS(id=ident, qr=1, rd=1, ra=1, rcode=rcode, qd=DNSQR(qname=name, qtype=qtype), an=records)
    reply = (Ether(src="02:00:00:00:00:35", dst=mac) / IP(src=RESOLVER, dst=client, id=rng.randint(1, 65535), ttl=64)
             / UDP(sport=53, dport=port) / dns.compress())
    reply.time = START + offset + rng.uniform(0.004, 0.06)
    packets.extend([query, reply])


# 1. Ordinary browsing from nine workstations
sites = ["www.redriver.example", "mail.redriver.example", "files.redriver.example", "news.daily.example",
         "cdn.daily.example", "login.payroll.example", "maps.route.example", "img.shopfront.example",
         "api.weather.example", "www.supplier.example"]
clients = [f"192.0.2.{n}" for n in (21, 22, 24, 27, 30, 34, 36, 41, 45)]
for client in clients:
    for _ in range(rng.randint(22, 40)):
        name = rng.choice(sites)
        qtype = "AAAA" if rng.random() < 0.3 else "A"
        data = f"2001:db8::{rng.randint(1, 999):x}" if qtype == "AAAA" else f"198.51.100.{rng.randint(1, 250)}"
        lookup(rng.uniform(0, 2395), client, name, qtype, [(qtype, 300, data)])

# 2. Typos and one PC with a wrong search suffix: many failures, no attack
for _ in range(9):
    lookup(rng.uniform(0, 2395), rng.choice(clients), rng.choice(["wwww.daily.example", "mial.redriver.example"]), "A", rcode=3)
for k in range(48):
    lookup(20 + k * 49 + rng.uniform(-3, 3), "192.0.2.36", "printer2.corp.redriver.example.redriver.example", "A", rcode=3)

# 3. Printer fleet check-in: perfectly regular, harmless
for k in range(40):
    lookup(5 + k * 60, "192.0.2.27", "status.printfleet.example", "A", [("A", 30, "198.51.100.77")])

# 4. Antivirus file reputation: long hashed names, harmless
for burst in (240, 1010, 1900):
    for k in range(32):
        digest = f"{rng.getrandbits(128):032x}"
        lookup(burst + k * 0.8 + rng.uniform(0, 0.4), "192.0.2.41", f"{digest}.lookup.avshield.example", "A", [("A", 60, "127.0.0.1")])

# 5. The tunnel: a file leaves n.grady's PC in base32 labels
regions = ["North", "South", "Central", "Gulf"]
names = ["Alder Supply", "Birch Freight", "Cedar Tools", "Dove Foods", "Elm Electric", "Fern Plumbing", "Granite Works",
         "Harbor Ice", "Indigo Print", "Juniper Farms", "Kestrel Auto", "Lark Dental"]
lines = ["customer_id,company,region,credit_limit"]
lines += [f"RR-{4100 + i},{names[i % 12]} {i // 12 + 1},{rng.choice(regions)},{rng.randrange(5, 90) * 500}" for i in range(110)]
payload = ("\n".join(lines) + "\n").encode()
chunks = [payload[i:i + 30] for i in range(0, len(payload), 30)]
t = 12 * 60.0
for seq, chunk in enumerate(chunks):
    label = base64.b32encode(chunk).decode().rstrip("=").lower()
    ack = base64.b32encode(rng.randbytes(10)).decode().lower()
    lookup(t, "192.0.2.34", f"{seq:04x}{label}.t.sync-cdn.example", "TXT", [("TXT", 1, ack)])
    t += rng.uniform(6.0, 9.0)

packets.sort(key=lambda p: float(p.time))
wrpcap(str(OUT), packets)
print(f"{OUT.name}: {len(packets)} packets, {OUT.stat().st_size:,} bytes, {len(chunks)} tunnel queries, {len(payload):,} byte payload, ends {t:.0f}s")
