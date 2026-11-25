"""Collect the names of the UNESCO records in other languages: app/seed_data/search_names.json.

Usage (from backend/):
    python scripts/fetch_names.py

A visitor may type a place's name in their own language ("Kölner Dom", "Catedral de Burgos").
Wikidata holds each site's name in many languages. The site is found by its World Heritage ID
(property P757), as for the photos; nothing is matched by name. The names are used for search
only and are never shown. The database is not touched: run `make search` afterwards.
"""

import json
import re
import sys
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.config import settings  # noqa: E402
from app.services.images import whc_id  # noqa: E402
from fetch_images import get_json  # noqa: E402

SEED_DIR = Path(__file__).resolve().parents[1] / "app" / "seed_data"
LANGUAGES = ["de", "fr", "es", "it", "pt", "nl", "pl"]
# "292" or "292bis" is the site itself (bis, ter, rev mark a revised inscription); "1363-090" is one of its components.
OWN_ITEM = re.compile(r"^(\d+)[a-z]*$")

SPARQL = """
SELECT ?id ?label WHERE {
  ?item wdt:P757 ?id ; rdfs:label ?label .
  FILTER(LANG(?label) IN (%s))
}
ORDER BY ?id ?label
""" % ", ".join(f'"{lang}"' for lang in LANGUAGES)


def main() -> None:
    records = [r for r in json.loads((SEED_DIR / "records.json").read_text(encoding="utf-8")) if r["src"] == "unesco"]
    with httpx.Client(headers={"User-Agent": settings.IMAGES_USER_AGENT}, timeout=120, follow_redirects=True) as client:
        data = get_json(client, "https://query.wikidata.org/sparql", {"format": "json", "query": SPARQL})

    names: dict[str, list[str]] = {}
    for row in data["results"]["bindings"]:
        own = OWN_ITEM.match(row["id"]["value"])
        if own:
            names.setdefault(own.group(1), []).append(row["label"]["value"])

    rows = []
    for rec in records:
        own = rec["n"].casefold()
        found = list(dict.fromkeys(n for n in names.get(whc_id(rec.get("up")) or "", []) if n.casefold() != own))
        if found:
            rows.append({"record_id": rec["id"], "names": found})
    (SEED_DIR / "search_names.json").write_text(json.dumps(rows, ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
    print(f"records={len(records)} with_other_names={len(rows)} names={sum(len(r['names']) for r in rows)}")


if __name__ == "__main__":
    main()
