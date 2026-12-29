"""How often does the close pair test cry wolf, and how small a signal can it see?

Builds thousands of made-up call logs with a known truth and runs the same test on each:
date shuffles, p below 0.05. Writes data/contact-calibration.json. Needs: pip install numpy
"""
import json
from pathlib import Path

import numpy as np

DATA = Path(__file__).resolve().parent.parent / "data"
rng = np.random.default_rng(142)
LOGS, SHUFFLES = 1000, 199
DAYS, WINDOW = 28, 10
CALLS = [11, 10, 4, 4]  # how the 29 calls to 555-0142 split between four callers
CALLER = np.repeat(np.arange(4), CALLS)


def pairs(day, clock, minutes, caller):
    """Close pairs in each row: back to back calls, different callers, inside the window."""
    start = day * 1440.0 + clock
    order = np.argsort(start, axis=-1, kind="stable")
    s = np.take_along_axis(start, order, -1)
    m = np.take_along_axis(np.broadcast_to(minutes, start.shape), order, -1)
    c = np.take_along_axis(np.broadcast_to(caller, start.shape), order, -1)
    gap = s[..., 1:] - (s[..., :-1] + m[..., :-1])
    return ((c[..., 1:] != c[..., :-1]) & (gap <= WINDOW)).sum(-1)


def p_value(day, clock, minutes, caller):
    seen = pairs(day[None], clock[None], minutes[None], caller[None])[0]
    shuffled = rng.permuted(np.tile(day, (SHUFFLES, 1)), axis=1)
    null = pairs(shuffled, np.tile(clock, (SHUFFLES, 1)), minutes[None], caller[None])
    return (1 + (null >= seen).sum()) / (SHUFFLES + 1)


def random_log(habits):
    """Four people who have nothing to do with each other, all calling in the evening."""
    usual = rng.uniform(17.5 * 60, 20.5 * 60, 4)
    clock = usual[CALLER] + rng.normal(0, 35, len(CALLER))
    if habits:  # each person sticks to two favorite weekdays
        favorite = np.array([rng.choice(7, 2, replace=False) for _ in range(4)])
        weekday = favorite[CALLER, rng.integers(0, 2, len(CALLER))]
        day = weekday + 7 * rng.integers(0, 4, len(CALLER))
    else:
        day = rng.integers(0, DAYS, len(CALLER))
    return day, clock, rng.integers(2, 10, len(CALLER)), CALLER


def relay_log(count):
    """The same people, but this many times one of them calls right after another."""
    day, clock, minutes, caller = random_log(False)
    first = np.flatnonzero(caller == 0)[:count]
    second = np.flatnonzero(caller == 1)[:count]
    day[second] = day[first]
    clock[second] = clock[first] + minutes[first] + rng.uniform(1, 9, count)
    return day, clock, minutes, caller


def share_flagged(make):
    return float(np.mean([p_value(*make()) < 0.05 for _ in range(LOGS)]))


result = {
    "logs": LOGS,
    "unrelated": share_flagged(lambda: random_log(False)),
    "habits": share_flagged(lambda: random_log(True)),
    "relays": {str(k): share_flagged(lambda k=k: relay_log(k)) for k in (2, 3, 4, 6, 8)},
}
(DATA / "contact-calibration.json").write_text(json.dumps(result, indent=2) + "\n")
print(json.dumps(result, indent=2))
