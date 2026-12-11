"""Merge the drafted World Heritage sites (scripts/unesco_new_sites.json) into app/seed_data/records.json.

Usage (from backend/):
    python scripts/add_unesco_sites.py

Criteria and official website come from the Wikidata facts (scripts/unesco_wikidata.json, written by
scripts/fetch_unesco.py); the category (Cultural, Natural, Mixed) follows from the criteria. Everything
else is taken from the draft as written. Prints every place where the draft's year of inscription differs
from Wikidata's, for a person to check.

A site already in records.json (same World Heritage ID and country) is left alone, so the script can be
re-run. The UNESCO records stay together and in order of country; new ones get the next free ids
(unesco-402 onwards) and every record's seq is renumbered in file order. Run `make seed-reset` afterwards.
"""

import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.services.images import whc_id  # noqa: E402

HERE = Path(__file__).resolve().parent
RECORDS = HERE.parent / "app" / "seed_data" / "records.json"
ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x"]
DRAFTED = ["n", "ci", "la", "lo", "gx", "yi", "ht", "ap", "sy", "ey", "og", "cf", "fl", "d"]


def category(criteria: list[str]) -> str:
    cultural = any(ROMAN.index(c) < 6 for c in criteria)
    natural = any(ROMAN.index(c) >= 6 for c in criteria)
    return "Mixed" if cultural and natural else "Natural" if natural else "Cultural"


def main() -> None:
    records = json.loads(RECORDS.read_text(encoding="utf-8"))
    facts = {(f["wh_id"], f["country"]): f for f in json.loads((HERE / "unesco_wikidata.json").read_text(encoding="utf-8"))}
    draft = json.loads((HERE / "unesco_new_sites.json").read_text(encoding="utf-8"))["sites"]

    present = {(whc_id(r.get("up")), r["c"]) for r in records if r["src"] == "unesco"}
    taken = {int(m.group(1)) for r in records if (m := re.fullmatch(r"unesco-(\d+)", r["id"]))}
    next_id = max(taken) + 1
    added, problems = [], []
    for site in draft:
        key = (site["wh"], site["c"])
        if key in present:
            continue
        missing = [f for f in DRAFTED if f not in site]
        if missing:
            sys.exit(f"{key}: missing {missing}")
        found = facts.get(key)
        if found is None:
            sys.exit(f"{key}: not in unesco_wikidata.json")
        own = found["own"]
        criteria = sorted({c for item in own for c in item["criteria"]}, key=ROMAN.index)
        if not criteria:
            sys.exit(f"{key}: no criteria on Wikidata")
        years = {item["inscribed"] for item in own if item["inscribed"]}
        if years and site["yi"] not in years:
            problems.append(f"{key[0]} {key[1]}: draft yi {site['yi']}, Wikidata {sorted(years)}")
        record = {
            "id": f"unesco-{next_id}", "src": "unesco", "seq": 0, "n": site["n"], "c": site["c"], "ci": site["ci"],
            "yi": site["yi"], "uc": category(criteria), "cr": ", ".join(criteria), "ht": site["ht"], "ap": site["ap"],
            "d": site["d"], "up": f"https://whc.unesco.org/en/list/{site['wh']}",
            "ow": next((item["website"] for item in own if item["website"]), None),
            "la": site["la"], "lo": site["lo"], "sy": site["sy"], "ey": site["ey"], "og": site["og"], "cf": site["cf"],
            "fl": site["fl"], "ov": site.get("ov", False), "k": "site", "gx": site["gx"],
        }
        if site["ht"] == "natural":
            record["natural_top"] = True
        added.append(record)
        present.add(key)
        next_id += 1

    unesco = sorted([r for r in records if r["src"] == "unesco"] + added, key=lambda r: r["c"])  # stable: keeps the order within a country
    merged = unesco + [r for r in records if r["src"] != "unesco"]
    for seq, record in enumerate(merged):
        record["seq"] = seq
    RECORDS.write_text(json.dumps(merged, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")  # the file's own format: one line
    print(f"added={len(added)} unesco={len(unesco)} records={len(merged)}")
    for line in problems:
        print("  year differs:", line)


if __name__ == "__main__":
    main()
