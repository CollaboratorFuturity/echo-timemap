"""Collect the World Heritage sites of the countries added on 2026-12-11 from Wikidata: scripts/unesco_wikidata.json.

Usage (from backend/):
    python scripts/fetch_unesco.py

The 402 sites of the 27 EU member states came with the prototype. This script gathers the facts
for the sites of the European countries added to the map (COUNTRIES below): World Heritage ID,
Wikidata items, English labels and descriptions, coordinates, criteria, year of inscription,
official website and the place each item is located in. Wikidata is CC0.

It writes facts only. The fields that need judgment (official name, period, heritage layer, a one-line
description, city) are drafted by hand in scripts/unesco_new_sites.json, and scripts/add_unesco_sites.py
merges both into app/seed_data/records.json.

A site that spans several countries is one record per country, as for the EU sites. Its coordinates
in a country come from the site's component items in that country (IDs like "1187-012").
The database is not touched.
"""

import json
import re
import sys
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.config import settings  # noqa: E402
from fetch_images import get_json  # noqa: E402

OUT = Path(__file__).with_name("unesco_wikidata.json")

# Record country name -> Wikidata item. Decided 2026-12-11; Belarus, Turkey, Georgia, Armenia, Azerbaijan,
# Russia and Kosovo were left out for now (see docs/TODO.md).
COUNTRIES = {
    "Albania": "Q222", "Andorra": "Q228", "Bosnia and Herzegovina": "Q225", "Iceland": "Q189",
    "Moldova": "Q217", "Montenegro": "Q236", "North Macedonia": "Q221", "Norway": "Q20",
    "San Marino": "Q238", "Serbia": "Q403", "Switzerland": "Q39", "Ukraine": "Q212",
    "United Kingdom": "Q145", "Vatican City": "Q237",
}
BY_QID = {qid: name for name, qid in COUNTRIES.items()}
WORLD_HERITAGE_SITE = "Q9259"
# "292" or "292bis" is the site itself (bis, ter, rev mark a revised inscription); "1363-090" is one of its components.
OWN_ITEM = re.compile(r"^(\d+)[a-z]*$")
COMPONENT = re.compile(r"^(\d+)-\d+")
ROMAN = re.compile(r"\((i|ii|iii|iv|v|vi|vii|viii|ix|x)\)")

SPARQL = "SELECT ?id ?item WHERE { ?item wdt:P757 ?id } ORDER BY ?id ?item"


def entities(client: httpx.Client, qids: list[str], props: str) -> dict[str, dict]:
    found: dict[str, dict] = {}
    for start in range(0, len(qids), 50):
        data = get_json(client, "https://www.wikidata.org/w/api.php", {
            "action": "wbgetentities", "format": "json", "ids": "|".join(qids[start:start + 50]),
            "props": props, "languages": "en"})
        found.update(data["entities"])
    return found


def values(entity: dict, prop: str) -> list:
    return [c["mainsnak"]["datavalue"]["value"] for c in entity.get("claims", {}).get(prop, [])
            if c.get("rank") != "deprecated" and c["mainsnak"].get("datavalue")]


def item_ids(entity: dict, prop: str) -> list[str]:
    return [v["id"] for v in values(entity, prop) if isinstance(v, dict) and "id" in v]


def inscription(entity: dict) -> tuple[int | None, int | None]:
    """Year of inscription and, for a site taken off the list, the year it was removed."""
    for claim in entity.get("claims", {}).get("P1435", []):
        value = claim["mainsnak"].get("datavalue", {}).get("value", {})
        if value.get("id") != WORLD_HERITAGE_SITE:
            continue
        year = lambda q: int(q[0]["datavalue"]["value"]["time"][1:5]) if q and q[0].get("datavalue") else None  # noqa: E731
        return year(claim.get("qualifiers", {}).get("P580")), year(claim.get("qualifiers", {}).get("P582"))
    return None, None


def label(entity: dict) -> str | None:
    return entity.get("labels", {}).get("en", {}).get("value")


def main() -> None:
    with httpx.Client(headers={"User-Agent": settings.IMAGES_USER_AGENT}, timeout=120, follow_redirects=True) as client:
        rows = get_json(client, "https://query.wikidata.org/sparql", {"format": "json", "query": SPARQL})["results"]["bindings"]
        own: dict[str, list[str]] = {}
        parts: dict[str, list[str]] = {}
        for row in rows:
            raw, qid = row["id"]["value"], row["item"]["value"].rsplit("/", 1)[1]
            if m := OWN_ITEM.match(raw):
                own.setdefault(m.group(1), []).append(qid)
            elif m := COMPONENT.match(raw):
                parts.setdefault(m.group(1), []).append(qid)
        every = sorted({q for qs in [*own.values(), *parts.values()] for q in qs})
        print(f"wikidata: {len(every)} items with a World Heritage ID", flush=True)
        info = entities(client, every, "claims|labels|descriptions|sitelinks")

        # Which sites have an item, own or component, in one of the countries.
        sites: dict[tuple[str, str], dict] = {}
        for wid in sorted(set(own) | set(parts), key=int):
            for qid in own.get(wid, []) + parts.get(wid, []):
                for country_qid in item_ids(info.get(qid, {}), "P17"):
                    if country_qid in BY_QID:
                        sites.setdefault((wid, BY_QID[country_qid]), {})

        places = sorted({p for qid in every for p in item_ids(info.get(qid, {}), "P131")})
        place_names = {q: label(e) for q, e in entities(client, places, "labels").items()}
        criteria_items = sorted({c for qid in every for c in item_ids(info.get(qid, {}), "P2614")})
        criteria_names = {}
        for q, e in entities(client, criteria_items, "labels").items():
            m = ROMAN.search(label(e) or "")
            if m:
                criteria_names[q] = m.group(1)

    def describe(qid: str) -> dict:
        e = info.get(qid, {})
        coords = [(round(v["latitude"], 4), round(v["longitude"], 4)) for v in values(e, "P625")]
        year, removed = inscription(e)
        return {
            "item": qid, "label": label(e), "description": e.get("descriptions", {}).get("en", {}).get("value"),
            "countries": [BY_QID.get(c, c) for c in item_ids(e, "P17")], "coords": coords,
            "criteria": [criteria_names[c] for c in item_ids(e, "P2614") if c in criteria_names],
            "inscribed": year, "removed": removed, "website": (values(e, "P856") or [None])[0],
            "located_in": [place_names.get(p) for p in item_ids(e, "P131")][:3],
            "enwiki": e.get("sitelinks", {}).get("enwiki", {}).get("title"),
        }

    out = []
    for (wid, country) in sorted(sites, key=lambda k: (k[1], int(k[0]))):
        in_country = [describe(q) for q in parts.get(wid, []) if COUNTRIES[country] in item_ids(info.get(q, {}), "P17")]
        out.append({"wh_id": wid, "country": country, "own": [describe(q) for q in own.get(wid, [])],
                    "components_here": len(in_country), "components_sample": in_country[:5]})
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    counts: dict[str, int] = {}
    for site in out:
        counts[site["country"]] = counts.get(site["country"], 0) + 1
    print(f"sites={len(out)} {counts}")


if __name__ == "__main__":
    main()
