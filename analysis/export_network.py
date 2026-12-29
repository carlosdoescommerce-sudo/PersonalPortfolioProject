"""Export the call network for link chart tools: entity and link tables plus GraphML.

Needs: pip install networkx
"""
import csv
from collections import Counter
from pathlib import Path

import networkx as nx

DATA = Path(__file__).resolve().parent.parent / "data"
NOTES = {"555-0125": "Bail bond company", "555-0142": "No registered owner", "555-0163": "Family, listed by two cousins", "555-0188": "Voicemail box"}
calls = {r["call_id"]: r for r in csv.DictReader(open(DATA / "contact-records.csv")) if r["number"] != "555-0117"}.values()

people = {c["booking"]: (c["pin_holder"], c["unit"]) for c in calls}
numbers = sorted({c["number"] for c in calls})
count, minutes, first, last = Counter(), Counter(), {}, {}
for c in sorted(calls, key=lambda r: r["start"]):
    pair = (c["booking"], c["number"])
    count[pair] += 1
    minutes[pair] += int(c["minutes"])
    first.setdefault(pair, c["start"])
    last[pair] = c["start"]

with open(DATA / "contact-entities.csv", "w", newline="") as f:
    out = csv.writer(f)
    out.writerow(["entity_id", "entity_type", "label", "detail"])
    out.writerows([b, "Person", name, f"Unit {unit}"] for b, (name, unit) in sorted(people.items()))
    out.writerows([n, "Phone", n, NOTES.get(n, "Family or friend")] for n in numbers)
with open(DATA / "contact-links.csv", "w", newline="") as f:
    out = csv.writer(f)
    out.writerow(["from_id", "to_id", "link_type", "calls", "minutes", "first_call", "last_call"])
    out.writerows([a, b, "Called", count[a, b], minutes[a, b], first[a, b], last[a, b]] for a, b in sorted(count))

graph = nx.Graph()
for b, (name, unit) in sorted(people.items()):
    graph.add_node(b, label=name, kind="Person", detail=f"Unit {unit}")
for n in numbers:
    graph.add_node(n, label=n, kind="Phone", detail=NOTES.get(n, "Family or friend"))
for (a, b), n in sorted(count.items()):
    graph.add_edge(a, b, weight=n, minutes=minutes[a, b])
nx.write_graphml(graph, DATA / "contact-network.graphml")

again = nx.read_graphml(DATA / "contact-network.graphml")
assert again.number_of_nodes() == len(people) + len(numbers) and again.number_of_edges() == len(count)
assert sum(d["weight"] for *_, d in again.edges(data=True)) == len(calls)
print(len(people), "people,", len(numbers), "numbers,", len(count), "links,", len(calls), "calls")
