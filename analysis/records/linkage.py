"""Same person or not? Matching bookings across two systems that spell names differently.

Needs: pip install splink jellyfish pandas
The people are invented, so the true answer is known and every method can be marked.
Writes data/record-linkage.json for the project page.
"""
import json
import logging
import random
import unicodedata
from datetime import date, timedelta
from pathlib import Path

import jellyfish
import pandas as pd
import splink.comparison_library as cl
from splink import DuckDBAPI, Linker, SettingsCreator, block_on

logging.disable(logging.WARNING)
ROOT = Path(__file__).resolve().parents[2]
R = random.Random(35)
SPANISH = "García Martínez Rodríguez López Hernández González Pérez Sánchez Ramírez Torres Flores Rivera Gómez Díaz Reyes Morales Cruz Ortiz Gutiérrez Chávez Ramos Ruiz Mendoza Álvarez Castillo Jiménez Vásquez Romero Herrera Medina Aguilar Vargas Guzmán Méndez Muñoz Salazar Garza Soto Vega Domínguez Núñez Peña Ríos Alvarado Sandoval Contreras Valdez Guerrero Estrada Ortega Cárdenas Murillo".split()
OTHER = "Smith Johnson Williams Brown Jones Miller Davis Wilson Anderson Thomas Taylor Moore Jackson Martin Lee Thompson White Harris Clark Lewis Robinson Walker Young Allen King Wright Scott Hill Green Adams Nelson Baker Hall Campbell Mitchell Carter Roberts Phillips Evans Turner Parker Collins Edwards Stewart Morris Murphy Cook Rogers Morgan Cooper Peterson Reed Bailey".split()
FIRST_S = "José Juan Luis Carlos Jesús Miguel Francisco Antonio Alejandro Jorge Pedro Manuel Ricardo Roberto Fernando Javier Rafael Raúl Sergio Ramón Andrés Óscar Héctor Víctor Eduardo María Guadalupe Rosa Ana Leticia Verónica".split()
FIRST_O = "James Robert John Michael David William Richard Joseph Thomas Christopher Daniel Matthew Anthony Mark Steven Andrew Joshua Kevin Brian Timothy Jeffrey Ryan Jacob Nicholas Eric Jonathan Mary Jennifer Linda Ashley Brenda".split()
SHORT = {"José": "Pepe", "Francisco": "Frank", "Jesús": "Chuy", "Guadalupe": "Lupe", "Antonio": "Tony", "Roberto": "Robert", "Miguel": "Michael", "Robert": "Bob", "Michael": "Mike", "William": "Bill", "Richard": "Rick", "Joseph": "Joe", "Christopher": "Chris", "Daniel": "Dan", "Matthew": "Matt", "Anthony": "Tony", "Steven": "Steve", "James": "Jim"}


def plain(s):
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn").upper()


def slip(s):
    """One typing mistake."""
    if len(s) < 4:
        return s
    i = R.randrange(1, len(s) - 1)
    return R.choice([s[:i] + s[i + 1:], s[:i] + s[i + 1] + s[i] + s[i + 2:], s[:i] + s[i] + s[i:], s[:i] + R.choice("AEIOURNST") + s[i + 1:]])


def person(i):
    spanish = R.random() < 0.45
    born = date(1960, 1, 1) + timedelta(days=R.randrange(16000))
    return {"person": i, "spanish": spanish, "first": R.choice(FIRST_S if spanish else FIRST_O), "one": R.choice(SPANISH if spanish else OTHER), "two": R.choice(SPANISH) if spanish else "", "born": born, "house": str(R.randrange(100, 9999)), "street": R.choice(("LAMAR", "BURNET", "MANOR", "OLTORF", "RIVERSIDE", "CAMERON", "RUNDBERG", "SLAUGHTER", "WILLIAM CANNON", "PARMER"))}


def written(p, system):
    """How one system records that person."""
    first, one, two, born = p["first"], p["one"], p["two"], p["born"]
    if R.random() < 0.10:
        first = SHORT.get(first, first)
    first, one, two = plain(first), plain(one), plain(two)
    if two:  # the same person can be entered four ways
        last = R.choices([f"{one} {two}", one, f"{one}-{two}", two], [0.40, 0.38, 0.12, 0.10])[0]
    else:
        last = one
    if R.random() < 0.06:
        last = slip(last)
    if R.random() < 0.05:
        first = slip(first)
    dob = born.isoformat()
    if R.random() < 0.03 and born.day <= 12:
        dob = date(born.year, born.day, born.month).isoformat()
    elif R.random() < 0.03:
        dob = (born + timedelta(days=R.choice((-1, 1, 10, -10, 365, -365)))).isoformat()
    moved = R.random() < 0.35
    return {"unique_id": f"{system}{p['person']}", "person": p["person"], "spanish": p["spanish"], "first_name": first, "last_name": last, "dob": dob, "house": str(R.randrange(100, 9999)) if moved else p["house"], "street": R.choice(("LAMAR", "BURNET", "MANOR", "OLTORF", "PARMER")) if moved else p["street"]}


def relative(p, i):
    """A twin, a brother or sister, or a son with his father's name, living at the same address."""
    kind = R.choice(("twin", "sibling", "junior"))
    q = {**p, "person": i}
    if kind == "junior":
        q["born"] = p["born"] + timedelta(days=R.randrange(7000, 11000))
    else:
        q["first"] = R.choice([f for f in (FIRST_S if p["spanish"] else FIRST_O) if f != p["first"]])
        if kind == "sibling":
            q["born"] = p["born"] + timedelta(days=R.randrange(400, 3000))
    return q


people = []
for i in range(6000):
    people.append(relative(people[-1], i) if people and R.random() < 0.06 else person(i))
jail = pd.DataFrame([written(p, "J") for p in people[:4500]])
calls = pd.DataFrame([written(p, "C") for p in people[1500:]])
for t in (jail, calls):
    parts = t.last_name.str.replace("-", " ").str.split()
    t["sur_a"], t["sur_b"] = parts.str[0], parts.str[1]
    t["year"] = t.dob.str[:4]
    t["surnames"] = parts.map(sorted)
truth = {(f"J{p['person']}", f"C{p['person']}") for p in people[1500:4500]}
group = {f"J{p['person']}": p["spanish"] for p in people}


def marks(found, only=None):
    f = {x for x in found if only is None or group[x[0]] == only}
    t = {x for x in truth if only is None or group[x[0]] == only}
    hit = len(f & t)
    return {"found": len(f), "right": hit, "wrong": len(f) - hit, "missed": len(t) - hit, "precision": round(hit / max(1, len(f)), 4), "recall": round(hit / len(t), 4)}


def simple(rule):
    by = {}
    for r in calls.itertuples():
        by.setdefault(r.dob, []).append(r)
    return {(a.unique_id, b.unique_id) for a in jail.itertuples() for b in by.get(a.dob, []) if rule(a, b)}


exact = simple(lambda a, b: a.first_name == b.first_name and a.last_name == b.last_name)
sound = simple(lambda a, b: jellyfish.soundex(a.first_name) == jellyfish.soundex(b.first_name) and jellyfish.soundex(a.last_name) == jellyfish.soundex(b.last_name))


def probabilistic(surname, blocks):
    settings = SettingsCreator(link_type="link_only", blocking_rules_to_generate_predictions=blocks, comparisons=[cl.JaroWinklerAtThresholds("first_name", [0.92, 0.8]), surname, cl.DateOfBirthComparison("dob", input_is_string=True), cl.ExactMatch("house"), cl.ExactMatch("street")], retain_matching_columns=False)
    db = DuckDBAPI()
    linker = Linker([db.register(jail, dataset_display_name="jail"), db.register(calls, dataset_display_name="calls")], settings, log_level=None)
    linker.training.estimate_probability_two_random_records_match([block_on("first_name", "last_name", "dob")], recall=0.45)
    linker.training.estimate_u_using_random_sampling(max_pairs=3e6, seed=1)
    linker.training.estimate_parameters_using_expectation_maximisation(block_on("dob"))
    linker.training.estimate_parameters_using_expectation_maximisation(block_on("house", "street"))
    p = linker.inference.predict(threshold_match_probability=0.01).as_pandas_dataframe()
    left = p.unique_id_l.where(p.unique_id_l.str.startswith("J"), p.unique_id_r)
    right = p.unique_id_r.where(p.unique_id_l.str.startswith("J"), p.unique_id_l)
    return linker, pd.DataFrame({"j": left, "c": right, "p": p.match_probability, "w": p.match_weight})


usual = cl.JaroWinklerAtThresholds("last_name", [0.92, 0.8])
aware = cl.CustomComparison(output_column_name="surnames", comparison_levels=[
    {"sql_condition": "surnames_l IS NULL OR surnames_r IS NULL", "label_for_charts": "missing", "is_null_level": True},
    {"sql_condition": "surnames_l = surnames_r", "label_for_charts": "same surnames, any order or hyphen"},
    {"sql_condition": "len(list_intersect(surnames_l, surnames_r)) > 0", "label_for_charts": "one surname shared"},
    {"sql_condition": "greatest(jaro_winkler_similarity(sur_a_l, sur_a_r), jaro_winkler_similarity(sur_a_l, coalesce(sur_b_r, '')), jaro_winkler_similarity(coalesce(sur_b_l, ''), sur_a_r)) >= 0.9", "label_for_charts": "a surname nearly the same"},
    {"sql_condition": "ELSE", "label_for_charts": "different"}])
blocks = [block_on("dob"), block_on("first_name", "year"), block_on("house", "street"), block_on("last_name", "year")]
_, a = probabilistic(usual, blocks)
linker, b = probabilistic(aware, blocks)


def at(t, cut):
    return {(r.j, r.c) for r in t[t.p >= cut].itertuples()}


def both(found):
    return {"all": marks(found), "spanish": marks(found, True), "other": marks(found, False)}


methods = [("Exact name and birth date", exact), ("Soundex and birth date", sound), ("Probability model, usual name rule", at(a, 0.95)), ("Probability model, two surname rule", at(b, 0.95))]
out = {"jail": len(jail), "calls": len(calls), "pairs": len(jail) * len(calls), "truth": len(truth), "spanish": sum(group[j] for j, _ in truth), "methods": [{"name": k, **both(v)} for k, v in methods], "curve": []}
for cut in (0.5, 0.8, 0.9, 0.95, 0.99, 0.999, 0.9999):
    out["curve"].append({"cut": cut, "usual": marks(at(a, cut)), "aware": marks(at(b, cut))})
review = b[(b.p >= 0.05) & (b.p < 0.95)]
out["review"] = {"pairs": len(review), "right": int(sum((r.j, r.c) in truth for r in review.itertuples()))}
weights = []
for c in linker.misc.save_model_to_json()["comparisons"]:
    for lv in c["comparison_levels"]:
        if "m_probability" in lv and "u_probability" in lv:
            import math
            weights.append([c["output_column_name"], lv.get("label_for_charts", ""), round(math.log2(lv["m_probability"] / lv["u_probability"]), 1)])
out["weights"] = weights
example = lambda j, c: [jail[jail.unique_id == j].iloc[0][["first_name", "last_name", "dob"]].tolist(), calls[calls.unique_id == c].iloc[0][["first_name", "last_name", "dob"]].tolist()]
gained = sorted((at(b, 0.95) & truth) - at(a, 0.95))
false = sorted(at(b, 0.95) - truth)
out["gained"] = [example(*x) for x in gained[:6]]
out["false"] = [example(*x) for x in false[:4]]
(ROOT / "data" / "record-linkage.json").write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False) + "\n")
for m in out["methods"]:
    print(f"{m['name']:38}", *(f"{g}: precision {m[g]['precision']:.1%} recall {m[g]['recall']:.1%}" for g in ("all", "spanish", "other")))
print(out["review"], out["weights"], out["gained"][:3], out["false"], sep="\n")
