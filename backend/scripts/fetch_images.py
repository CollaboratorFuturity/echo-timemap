"""Find photos for the UNESCO records on Wikimedia and write app/seed_data/images.json.

Usage (from backend/):
    python scripts/fetch_images.py

Nothing is downloaded here and the database is not touched: the script only records
which photos to use and their credits. The files are fetched later by
`make images` (python -m app.services.images).

How a photo is found, with no matching by name:
  1. A record's UNESCO URL ends in its World Heritage ID.
  2. Wikidata stores the same ID as property P757. The item's lead image (P18) comes first.
  3. Then the photos used in the item's Wikipedia articles (English first, then de/fr/es/it), going on to
     the next language while there are fewer than 10 candidates.
  4. Wikimedia Commons gives author, license and size for each file.

Only those two curated places are used. Requests are sequential and retried when
Wikimedia rate-limits; a request that never succeeds stops the run rather than
leaving a silent gap.
"""

import json
import sys
import time
import urllib.parse
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.config import settings  # noqa: E402
from app.services.images import FULL_WIDTH, choose, clean_credit, is_photo_title, whc_id  # noqa: E402

SEED_DIR = Path(__file__).resolve().parents[1] / "app" / "seed_data"
LANGUAGES = ["en", "de", "fr", "es", "it"]  # article preference
CANDIDATES_PER_RECORD = 10
BATCH = 40  # file titles per Commons request

SPARQL = """
SELECT ?id ?item ?img ?article WHERE {
  ?item wdt:P757 ?id .
  OPTIONAL { ?item wdt:P18 ?img }
  OPTIONAL {
    VALUES ?site { %s }
    ?article schema:about ?item ; schema:isPartOf ?site .
  }
}
""" % " ".join(f"<https://{lang}.wikipedia.org/>" for lang in LANGUAGES)


def get_json(client: httpx.Client, url: str, params: dict | None = None, missing_ok: bool = False) -> dict | None:
    """GET JSON, backing off while rate-limited. Raises if it never succeeds."""
    for attempt in range(8):
        try:
            response = client.get(url, params=params)
        except httpx.HTTPError as exc:
            print(f"  retry ({exc.__class__.__name__}) {url[:80]}", flush=True)
        else:
            if response.status_code == 200:
                return response.json()
            if missing_ok and 400 <= response.status_code < 500 and response.status_code != 429:
                return None  # the page is not there (or its name is not accepted); nothing to retry
            print(f"  retry (HTTP {response.status_code}) {url[:80]}", flush=True)
        time.sleep(min(90, 3 * 2**attempt))
    raise RuntimeError(f"request kept failing: {url}")


def wikidata_items(client: httpx.Client) -> dict[str, dict]:
    """World Heritage ID -> {"exact": bool, "images": [file titles], "articles": {lang: page name}}."""
    data = get_json(client, "https://query.wikidata.org/sparql", {"format": "json", "query": SPARQL})
    items: dict[str, dict] = {}
    for row in data["results"]["bindings"]:
        raw = row["id"]["value"]
        digits = "".join(ch for ch in raw[: len(raw) - len(raw.lstrip("0123456789"))])
        if not digits:
            continue
        exact = raw == digits  # "1363" is the site; "1363-090" or "931bis" is a part or revision
        entry = items.setdefault(digits, {"exact": False, "images": [], "articles": {}})
        if exact and not entry["exact"]:
            entry.update(exact=True, images=[], articles={})  # the site's own item replaces its parts
        elif entry["exact"] and not exact:
            continue
        if "img" in row:
            title = "File:" + urllib.parse.unquote(row["img"]["value"].split("Special:FilePath/")[1]).replace("_", " ")
            if title not in entry["images"]:
                entry["images"].append(title)
        if "article" in row:
            host, _, page = row["article"]["value"].removeprefix("https://").partition("/wiki/")
            entry["articles"].setdefault(host.split(".")[0], page)
    return items


def article_photos(client: httpx.Client, lang: str, page: str) -> list[str]:
    """File titles of the photos used in a Wikipedia article, in article order."""
    # The page name is already percent-encoded, except that a "/" inside it must not read as a path separator.
    name = page.replace("/", "%2F")
    data = get_json(client, f"https://{lang}.wikipedia.org/api/rest_v1/page/media-list/{name}", missing_ok=True)
    # Each Wikipedia names the file namespace in its own language ("Datei:", "Fichier:", "Archivo:"); Commons knows only "File:".
    titles = [it.get("title", "") for it in (data or {}).get("items", []) if it.get("type") == "image"]
    return ["File:" + title.partition(":")[2].replace("_", " ") for title in titles if ":" in title]


def commons_info(client: httpx.Client, titles: list[str]) -> dict[str, dict]:
    """File title -> rendition and credit, for files that exist on Commons."""
    info: dict[str, dict] = {}
    for start in range(0, len(titles), BATCH):
        data = get_json(client, "https://commons.wikimedia.org/w/api.php", {
            "action": "query", "format": "json", "prop": "imageinfo", "titles": "|".join(titles[start:start + BATCH]),
            "iiprop": "url|extmetadata|size", "iiurlwidth": FULL_WIDTH, "iiextmetadatafilter": "Artist|LicenseShortName"})
        renamed = {n["to"]: n["from"] for n in data["query"].get("normalized", [])}
        for page in data["query"]["pages"].values():
            ii = (page.get("imageinfo") or [None])[0]
            if not ii or "thumburl" not in ii:
                continue  # not on Commons (for example a fair-use file kept on one Wikipedia)
            meta = ii.get("extmetadata", {})
            entry = {
                "commons_title": page["title"], "commons_url": ii["descriptionurl"],
                "author": clean_credit(meta.get("Artist", {}).get("value")) or None,
                "license": clean_credit(meta.get("LicenseShortName", {}).get("value")),
                "width": ii["thumbwidth"], "height": ii["thumbheight"], "original_width": ii["width"],
                "remote_url": ii["thumburl"].split("?")[0],
            }
            info[page["title"]] = entry
            if page["title"] in renamed:
                info[renamed[page["title"]]] = entry
        print(f"  commons {min(start + BATCH, len(titles))}/{len(titles)}", flush=True)
        time.sleep(0.5)
    return info


def main() -> None:
    records = [r for r in json.loads((SEED_DIR / "records.json").read_text(encoding="utf-8")) if r["src"] == "unesco"]
    with httpx.Client(headers={"User-Agent": settings.IMAGES_USER_AGENT}, timeout=60, follow_redirects=True) as client:
        items = wikidata_items(client)
        print(f"wikidata: {len(items)} World Heritage IDs", flush=True)

        wanted: dict[str, list[tuple[str, str]]] = {}  # record id -> [(file title, source)]
        for n, rec in enumerate(records, 1):
            entry = items.get(whc_id(rec.get("up")) or "")
            picks: list[tuple[str, str]] = []
            if entry:
                picks += [(t, "wikidata_p18") for t in entry["images"] if is_photo_title(t)]
                # Articles in order of language preference, until there are enough candidates: a short article
                # in the first language no longer leaves a site with one photo or none.
                for lang in LANGUAGES:
                    if lang not in entry["articles"] or len(picks) >= CANDIDATES_PER_RECORD:
                        continue
                    seen = {t for t, _ in picks}
                    picks += [(t, "wikipedia_article") for t in dict.fromkeys(article_photos(client, lang, entry["articles"][lang]))
                              if is_photo_title(t) and t not in seen]
                    time.sleep(0.2)
            wanted[rec["id"]] = picks[:CANDIDATES_PER_RECORD]
            if n % 25 == 0:
                print(f"  articles {n}/{len(records)}", flush=True)

        info = commons_info(client, sorted({t for picks in wanted.values() for t, _ in picks}))

    rows, with_photo = [], 0
    for rec in records:
        chosen = choose([{**info[t], "source": source} for t, source in wanted[rec["id"]] if t in info])
        with_photo += bool(chosen)
        for position, c in enumerate(chosen):
            rows.append({"record_id": rec["id"], "position": position, "source": c["source"],
                         "commons_title": c["commons_title"], "commons_url": c["commons_url"], "author": c["author"],
                         "license": c["license"], "width": c["width"], "height": c["height"], "remote_url": c["remote_url"]})

    (SEED_DIR / "images.json").write_text(json.dumps(rows, ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
    print(f"records={len(records)} with_photo={with_photo} photos={len(rows)} "
          f"no_wikidata_item={sum(1 for r in records if (whc_id(r.get('up')) or '') not in items)}")


if __name__ == "__main__":
    main()
