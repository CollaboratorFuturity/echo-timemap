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

A record that ends up with no photo that way gets a second try, in this order:
  5. The lead images of the site's component items (IDs like "1660-002").
  6. The files in the Commons category that the item or its components name (P373).
  7. A Wikidata item chosen by hand for that World Heritage ID (scripts/image_items.json), for the few
     sites whose own item has nothing usable or does not exist: its lead image, articles and category.
The same file lists files to skip because they are not photos of the place (a plaque, an old map).

Requests are sequential and retried when Wikimedia rate-limits; a request that never
succeeds stops the run rather than leaving a silent gap.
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
# Choices made by hand, each with its reason: "items" maps a World Heritage ID to a Wikidata item to use when
# the site's own item gives nothing; "skip" lists file titles (or their beginnings) that are not photos of the place.
HAND_PICKED = json.loads(Path(__file__).with_name("image_items.json").read_text(encoding="utf-8"))
SKIP = tuple(entry["title"] for entry in HAND_PICKED["skip"])
LANGUAGES = ["en", "de", "fr", "es", "it"]  # article preference
CANDIDATES_PER_RECORD = 10
CATEGORY_FILES = 40  # files read from one Commons category
BATCH = 40  # file titles per Commons request

SPARQL = """
SELECT ?id ?item ?img ?category ?article WHERE {
  ?item wdt:P757 ?id .
  OPTIONAL { ?item wdt:P18 ?img }
  OPTIONAL { ?item wdt:P373 ?category }
  OPTIONAL {
    VALUES ?site { %s }
    ?article schema:about ?item ; schema:isPartOf ?site .
  }
}
ORDER BY ?id ?item ?img ?category ?article
""" % " ".join(f"<https://{lang}.wikipedia.org/>" for lang in LANGUAGES)

Candidate = tuple[str, str]  # (file title, how it was found)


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


def _empty() -> dict:
    return {"images": [], "articles": {}, "categories": []}


def _add(target: dict, row: dict) -> None:
    if "img" in row:
        title = "File:" + urllib.parse.unquote(row["img"]["value"].split("Special:FilePath/")[1]).replace("_", " ")
        if title not in target["images"]:
            target["images"].append(title)
    if "category" in row and row["category"]["value"] not in target["categories"]:
        target["categories"].append(row["category"]["value"])
    if "article" in row:
        host, _, page = row["article"]["value"].removeprefix("https://").partition("/wiki/")
        target["articles"].setdefault(host.split(".")[0], page)


def wikidata_items(client: httpx.Client) -> dict[str, dict]:
    """World Heritage ID -> {"own": ..., "parts": ...}, each {"images": [titles], "articles": {lang: page}, "categories": [names]}.

    "own" is the item whose ID is the number itself ("1363"); "parts" gathers the items of its
    components and revisions ("1363-090", "931bis").
    """
    data = get_json(client, "https://query.wikidata.org/sparql", {"format": "json", "query": SPARQL})
    items: dict[str, dict] = {}
    for row in data["results"]["bindings"]:
        raw = row["id"]["value"]
        digits = raw[: len(raw) - len(raw.lstrip("0123456789"))]
        if not digits:
            continue
        entry = items.setdefault(digits, {"has_own": False, "own": _empty(), "parts": _empty()})
        if raw == digits:
            entry["has_own"] = True
            _add(entry["own"], row)
        else:
            _add(entry["parts"], row)
    return items


def hand_picked_item(client: httpx.Client, qid: str) -> dict:
    """Lead image, articles and category of one Wikidata item, in the same shape as wikidata_items gives."""
    data = get_json(client, "https://www.wikidata.org/w/api.php", {
        "action": "wbgetentities", "format": "json", "ids": qid, "props": "claims|sitelinks"})
    entity = data["entities"][qid]
    values = lambda prop: [c["mainsnak"]["datavalue"]["value"] for c in entity.get("claims", {}).get(prop, [])  # noqa: E731
                           if c["mainsnak"].get("datavalue")]
    found = _empty()
    found["images"] = ["File:" + name.replace("_", " ") for name in values("P18")]
    found["categories"] = list(values("P373"))
    for lang in LANGUAGES:
        link = entity.get("sitelinks", {}).get(f"{lang}wiki")
        if link:
            found["articles"][lang] = urllib.parse.quote(link["title"].replace(" ", "_"))
    return found


def article_photos(client: httpx.Client, lang: str, page: str) -> list[str]:
    """File titles of the photos used in a Wikipedia article, in article order."""
    # The page name is already percent-encoded, except that a "/" inside it must not read as a path separator.
    name = page.replace("/", "%2F")
    data = get_json(client, f"https://{lang}.wikipedia.org/api/rest_v1/page/media-list/{name}", missing_ok=True)
    # Each Wikipedia names the file namespace in its own language ("Datei:", "Fichier:", "Archivo:"); Commons knows only "File:".
    titles = [it.get("title", "") for it in (data or {}).get("items", []) if it.get("type") == "image"]
    return ["File:" + title.partition(":")[2].replace("_", " ") for title in titles if ":" in title]


def category_files(client: httpx.Client, category: str) -> list[str]:
    """File titles in a Commons category (not its subcategories), in the category's own order."""
    data = get_json(client, "https://commons.wikimedia.org/w/api.php", {
        "action": "query", "format": "json", "list": "categorymembers", "cmtitle": f"Category:{category}",
        "cmtype": "file", "cmlimit": CATEGORY_FILES})
    return [member["title"] for member in data.get("query", {}).get("categorymembers", [])]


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


def _extend(picks: list[Candidate], titles: list[str], source: str) -> None:
    seen = {title for title, _ in picks}
    picks += [(title, source) for title in dict.fromkeys(titles)
              if is_photo_title(title) and title not in seen and not title.startswith(SKIP)]


def lead_and_articles(client: httpx.Client, found: dict, lead_source: str, article_source: str) -> list[Candidate]:
    """Candidates from an item: its lead images, then its articles in order of language preference
    until there are enough (a short article in the first language must not leave a site with one photo)."""
    picks: list[Candidate] = []
    _extend(picks, found["images"], lead_source)
    for lang in LANGUAGES:
        if lang in found["articles"] and len(picks) < CANDIDATES_PER_RECORD:
            _extend(picks, article_photos(client, lang, found["articles"][lang]), article_source)
            time.sleep(0.2)
    return picks[:CANDIDATES_PER_RECORD]


def second_try(client: httpx.Client, entry: dict | None, hand_picked: dict | None) -> list[Candidate]:
    """Candidates for a record that got no photo from its own item: components, categories, the hand-picked item."""
    picks: list[Candidate] = []
    sources = [entry["own"], entry["parts"]] if entry else []
    if entry and entry["has_own"]:
        _extend(picks, entry["parts"]["images"], "wikidata_part")
    for found in sources:
        for category in found["categories"]:
            _extend(picks, category_files(client, category), "commons_category")
            time.sleep(0.2)
    if hand_picked:
        picks += [c for c in lead_and_articles(client, hand_picked, "wikidata_related", "wikidata_related") if c not in picks]
        for category in hand_picked["categories"]:
            _extend(picks, category_files(client, category), "wikidata_related")
    return picks


def main() -> None:
    records = [r for r in json.loads((SEED_DIR / "records.json").read_text(encoding="utf-8")) if r["src"] == "unesco"]
    hand_picked_ids = HAND_PICKED["items"]
    with httpx.Client(headers={"User-Agent": settings.IMAGES_USER_AGENT}, timeout=60, follow_redirects=True) as client:
        items = wikidata_items(client)
        print(f"wikidata: {len(items)} World Heritage IDs", flush=True)

        wanted: dict[str, list[Candidate]] = {}
        for n, rec in enumerate(records, 1):
            entry = items.get(whc_id(rec.get("up")) or "")
            # A site without an item of its own is described by its components.
            primary = None if not entry else entry["own"] if entry["has_own"] else entry["parts"]
            wanted[rec["id"]] = lead_and_articles(client, primary, "wikidata_p18", "wikipedia_article") if primary else []
            if n % 25 == 0:
                print(f"  articles {n}/{len(records)}", flush=True)
        info = commons_info(client, sorted({t for picks in wanted.values() for t, _ in picks}))
        chosen = {rec["id"]: choose([{**info[t], "source": source} for t, source in wanted[rec["id"]] if t in info]) for rec in records}

        without = [rec for rec in records if not chosen[rec["id"]]]
        print(f"second try for {len(without)} records without a photo", flush=True)
        again: dict[str, list[Candidate]] = {}
        for rec in without:
            wid = whc_id(rec.get("up")) or ""
            picked = hand_picked_item(client, hand_picked_ids[wid]["item"]) if wid in hand_picked_ids else None
            again[rec["id"]] = second_try(client, items.get(wid), picked)
        info = commons_info(client, sorted({t for picks in again.values() for t, _ in picks}))
        for rec in without:
            chosen[rec["id"]] = choose([{**info[t], "source": source} for t, source in again[rec["id"]] if t in info])

    rows = [{"record_id": rec["id"], "position": position, "source": c["source"],
             "commons_title": c["commons_title"], "commons_url": c["commons_url"], "author": c["author"],
             "license": c["license"], "width": c["width"], "height": c["height"], "remote_url": c["remote_url"]}
            for rec in records for position, c in enumerate(chosen[rec["id"]])]
    (SEED_DIR / "images.json").write_text(json.dumps(rows, ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
    print(f"records={len(records)} with_photo={sum(1 for rec in records if chosen[rec['id']])} photos={len(rows)} "
          f"from_second_try={sum(1 for rec in without if chosen[rec['id']])} "
          f"no_wikidata_item={sum(1 for r in records if (whc_id(r.get('up')) or '') not in items)}")


if __name__ == "__main__":
    main()
