"""Recompute the New York City jail project in NumPy, without the browser code.

Needs: pip install numpy
Also compares the data with counts the city published elsewhere, and plants
fake follow-up attacks to see whether the main test would notice them.
"""
import json
from datetime import date
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
data = json.loads((ROOT / "data" / "nyc-jails.json").read_text())
rng = np.random.default_rng(5)
base = date.fromisoformat(data["from"])
days = (date.fromisoformat(data["to"]) - base).days + 1
months = [(y, m) for y in range(2018, 2027) for m in range(1, 13)][:107]
start = np.array([(date(y, m, 1) - base).days for y, m in months] + [days])

attacks = {k: np.array(v) for k, v in data["attacks"].items()}
split = {k: np.delete(v, data["sameHour"].get(k, [])) for k, v in attacks.items()}
counts = np.histogram(np.concatenate(list(attacks.values())), bins=start)[0]
assert counts.sum() == 2495 and sum(map(len, split.values())) == 2422

# 1. The city's oversight board printed its own monthly counts, September 2020 to September 2022.
board = [9, 16, 12, 9, 14, 19, 27, 40, 42, 41, 28, 39, 51, 38, 35, 46, 50, 32, 66, 43, 24, 39, 42, 40, 30]
first = months.index((2020, 9))
gap = np.abs(counts[first:first + 25] - np.array(board))
print("Board of Correction counts that match:", int((gap == 0).sum()), "of 25, largest difference", int(gap.max()))
assert (gap == 0).sum() == 24 and gap.max() == 1
fiscal = np.array([y + (m >= 7) for y, m in months])
report = {2019: 106, 2020: 123, 2021: 247, 2022: 491, 2023: 387}
for year, printed in report.items():
    assert abs(counts[fiscal == year].sum() - printed) <= 2, year

# 2. People held, checked against two head counts that were not used to build it.
published = {2019: 7938, 2020: 5841, 2021: 4961, 2022: 5559, 2023: 5873, 2024: 6206, 2025: 6823, 2026: 6954}
change = np.array(data["admitted"]) - np.array(data["discharged"])
held = np.cumsum(change) - change / 2
middle = [np.where(fiscal == y)[0].mean() for y in published]
for _ in range(60):
    miss = [p - held[fiscal == y].mean() for y, p in published.items()]
    held = held + np.interp(np.arange(107), middle, miss)
sept22 = held[months.index((2022, 9))]
dec24 = held[[months.index((2024, 11)), months.index((2024, 12))]].mean()
print(f"People held: {sept22:.0f} estimated, 5,816 published; {dec24:.0f} estimated, 6,692 published")
assert abs(sept22 / 5816 - 1) < 0.015 and abs(dec24 / 6692 - 1) < 0.015


# 3. When the rate changed. Every pair of cuts is scored from sums, longest steps first.
def steps(charge, shortest=4):
    c, p = np.append(0, counts.cumsum()), np.append(0, held.cumsum())
    best, back = {0: 0.0}, {}
    for end in range(shortest, 108):
        options = [(best[s] - (n := c[end] - c[s]) * np.log(n / (p[end] - p[s])) + charge, s) for s in best if end - s >= shortest]
        best[end], back[end] = min(options)
    cuts, end = [], 107
    while end:
        cuts.insert(0, (back[end], end))
        end = back[end]
    return cuts


charge = 2 * np.log(107)
rough = steps(charge)
expected = np.concatenate([np.full(b - a, counts[a:b].sum() / held[a:b].sum()) for a, b in rough]) * held
spread = ((counts - expected) ** 2 / expected).sum() / (107 - len(rough))
found = [(months[a], int(counts[a:b].sum()), round(1000 * counts[a:b].sum() / held[a:b].sum(), 1)) for a, b in steps(charge * spread)]
print("Steps:", found)
assert found == [((2018, 1), 231, 1.2), ((2020, 3), 139, 2.6), ((2021, 3), 1191, 6.5), ((2023, 11), 934, 3.8)]

# 4. Is one attack followed by others?
jails = [v for v in split.values() if len(v) >= 20]
month_of = np.searchsorted(start, np.arange(days), side="right") - 1
low, size = start[:-1], np.diff(start)


def close(v):
    c = np.bincount(v, minlength=days)
    return sum(int((c[g:] * c[:-g]).sum()) for g in range(1, 8))


def shuffle(v):
    return low[month_of[v]] + rng.integers(0, size[month_of[v]])


seen = sum(map(close, jails))
fair = np.array([sum(close(shuffle(v)) for v in jails) for _ in range(1999)])
naive = np.mean([sum(close(rng.integers(v.min(), v.max() + 1, len(v))) for v in jails) for _ in range(300)])
print(f"Pairs 1 to 7 days apart: {seen}. Same month shuffle {fair.mean():.0f} ({seen / fair.mean() - 1:+.1%}), p = {((fair >= seen).sum() + 1) / 2000:.3f}. Any day {naive:.0f} ({seen / naive - 1:+.0%})")
assert seen == 3778 and 1.02 < seen / fair.mean() < 1.04 and 1.5 < seen / naive < 1.65

# 5. Would the test notice? Turn some attacks into real follow-ups, 1 to 7 days after another one.
for share in (0, 0.05, 0.10):
    hits = 0
    for _ in range(60):
        fake = []
        for v in jails:
            v = shuffle(v)
            pick = rng.random(len(v)) < share
            v[pick] = np.minimum(rng.choice(v, pick.sum()) + rng.integers(1, 8, pick.sum()), days - 1)
            fake.append(v)
        real = sum(map(close, fake))
        hits += sum(sum(close(shuffle(v)) for v in fake) >= real for _ in range(99)) < 5
    print(f"Planted follow-ups {share:.0%}: noticed {hits / 60:.0%} of the time")
    assert (hits / 60 <= 0.17) if share == 0 else True
assert hits / 60 >= 0.65

# 6. Which jails next week? Each rule averages the last n weeks.
table = np.array([np.bincount(np.minimum(split[k] // 7, 465), minlength=466)[:465] for k in sorted(split) if len(split[k]) >= 20], float)


def rule(n, a, b):
    guess = np.stack([table[:, w - n:w].mean(axis=1) for w in range(a, b)], axis=1)
    real = table[:, a:b]
    top = np.argsort(-guess, axis=0, kind="stable")[:2]
    return np.sqrt(((guess - real) ** 2).mean()), np.take_along_axis(real, top, axis=0).sum() / real.sum()


early = {n: rule(n, 52, 261)[0] for n in (1, 2, 4, 8, 13, 26, 52)}
chosen = min(early, key=early.get)
late = rule(chosen, 261, 465)
print(f"Chosen on 2019 to 2022: last {chosen} weeks. From 2023, its two jails held {late[1]:.0%} of attacks. Last week alone: {rule(1, 261, 465)[1]:.0%}")
assert chosen == 13 and round(late[1], 2) == 0.57 and round(rule(1, 261, 465)[1], 2) == 0.48

# 7. Do fights come first? Compare weeks after more fights than that jail's usual with weeks after fewer.
after = {True: [0, 0], False: [0, 0]}
for jail, fights in data["fightsByWeek"].items():
    f = np.array(fights[:-1], float)
    y = np.bincount(np.minimum(split[jail] // 7, 465), minlength=466)[1:465]
    block = np.arange(464) // 8
    total = np.bincount(block, f)
    usual = (total / np.bincount(block))[block]
    for busy in after:
        weeks = ((f > usual) if busy else (f < usual)) & (total[block] >= 16)
        after[busy][0] += y[weeks].sum()
        after[busy][1] += weeks.sum()
ratio = after[True][0] / after[True][1] / (after[False][0] / after[False][1])
print(f"Attacks after a busy fight week, compared with a quiet one: {ratio - 1:+.0%}")
assert round(ratio, 2) == 1.09
hours = np.array(data["hours"]).sum(axis=0)
print(f"From 3 to 11 p.m.: {hours[15:23].sum() / hours.sum():.0%}. From 11 p.m. to 7 a.m.: {(hours[23] + hours[:7].sum()) / hours.sum():.0%}")
assert hours.sum() == 2495 and round(hours[15:23].sum() / 2495, 2) == 0.49
print("Everything matches the page.")
