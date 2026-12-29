"""Build data/dallas-royal-stix.json, a STIX 2.1 bundle for the Dallas ransomware brief.

Every relationship carries its source and a confidence value. Needs: pip install stix2
"""
import uuid
from pathlib import Path

import stix2

ROOT = Path(__file__).resolve().parent.parent
SPACE = uuid.UUID("6f1d7b1e-3f0a-5c1c-9b7e-2f5b0d0a1000")
MADE = "2026-12-29T00:00:00.000Z"
CITY = {"source_name": "City of Dallas after-action report, 2023",
        "url": "https://dallascityhall.com/DCH%20Documents/dallas-ransomware-incident-may-2023-incident-remediation-efforts-and-resolution.pdf"}
CISA = {"source_name": "CISA and FBI advisory AA23-061A", "url": "https://www.cisa.gov/news-events/cybersecurity-advisories/aa23-061a"}


def fixed(kind, name):
    return dict(id=f"{kind}--{uuid.uuid5(SPACE, kind + name)}", created=MADE, modified=MADE)


# technique, ATT&CK id (version 20.2, December 2026), seen in Dallas?
# The CISA advisory uses two older ids: T1562.001 is now T1685 and T1070.001 is now T1685.005.
TECHNIQUES = [
    ("Domain Accounts", "T1078.002", True), ("Remote Access Tools", "T1219", True), ("Data Encrypted for Impact", "T1486", True),
    ("Phishing", "T1566", False), ("Remote Desktop Protocol", "T1021.001", False), ("Exploit Public-Facing Application", "T1190", False),
    ("Group Policy Modification", "T1484.001", False), ("Disable or Modify Tools", "T1685", False),
    ("Clear Windows Event Logs", "T1685.005", False), ("Protocol Tunneling", "T1572", False),
]

author = stix2.Identity(name="Carlos Gomez portfolio", identity_class="individual", **fixed("identity", "author"))
city = stix2.Identity(name="City of Dallas", identity_class="organization", sectors=["government"], created_by_ref=author, **fixed("identity", "dallas"))
group = stix2.IntrusionSet(name="Royal", aliases=["Royal", "BlackSuit"], first_seen="2022-09-01T00:00:00Z", created_by_ref=author,
                           external_references=[CISA], **fixed("intrusion-set", "royal"))
malware = stix2.Malware(name="Royal ransomware", is_family=True, malware_types=["ransomware"], created_by_ref=author,
                        external_references=[CISA], **fixed("malware", "royal"))
objects = [author, city, group, malware]


def link(source, kind, target, refs, confidence, note):
    objects.append(stix2.Relationship(source_ref=source, relationship_type=kind, target_ref=target, description=note, confidence=confidence,
                                      created_by_ref=author, external_references=refs, **fixed("relationship", source.id + kind + target.id)))


link(group, "targets", city, [CITY], 95, "In the network from April 7, 2023. Encryption began May 3, 2023.")
link(group, "uses", malware, [CITY, CISA], 95, "Named in the city report.")
for name, tid, in_dallas in TECHNIQUES:
    url = f"https://attack.mitre.org/techniques/{tid.replace('.', '/')}/"
    pattern = stix2.AttackPattern(name=name, created_by_ref=author, external_references=[{"source_name": "mitre-attack", "external_id": tid, "url": url}],
                                  **fixed("attack-pattern", tid))
    objects.append(pattern)
    note = "Described in the city report. The ATT&CK mapping is the author's." if in_dallas else "Reported across the group's victims. Not confirmed for Dallas."
    link(group, "uses", pattern, [CITY] if in_dallas else [CISA], 85 if in_dallas else 60, note)

report = stix2.Report(name="Dallas Ransomware Brief", report_types=["threat-actor", "campaign"], published=MADE, created_by_ref=author,
                      object_refs=[o.id for o in objects], external_references=[CITY, CISA], **fixed("report", "dallas"))
bundle = stix2.Bundle(objects=[*objects, report], id=f"bundle--{uuid.uuid5(SPACE, 'bundle')}")
text = bundle.serialize(pretty=True)
stix2.parse(text)  # raises if anything breaks the STIX 2.1 rules
(ROOT / "data" / "dallas-royal-stix.json").write_text(text + "\n")
print(len(bundle.objects), "objects,", sum(o.type == "relationship" for o in bundle.objects), "relationships")
