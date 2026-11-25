# Task: search words for heritage records

Each line of your batch file is one record of a European cultural-heritage map:
`record_id | name | country | city | heritage type | short description`
(UNESCO World Heritage sites, museums, and cultural spaces).

For EVERY record, write the words a visitor might type into a search box to find this place,
in 8 languages: en, fr, de, es, it, pt, nl, pl. Use what you know about the place, not only the
short description: what kind of place it is, what it is famous for, its themes, periods, styles,
crafts and industries, materials, and the people tied to it.

Rules:
- 6 to 12 entries per language; an entry is one word or a short phrase (max 3 words).
- Real words a native speaker would type. Give singular and plural when they differ noticeably
  ("Kloster", "Klöster"). For people, give the name as that language writes it ("Kopernik" in pl,
  "Copernicus" in en, "Kopernikus" in de).
- In `en`, give synonyms and topics that are NOT already in the name or description (the record's
  own words are searchable already).
- Be specific to the place. Do NOT include: the country or its adjective, "Europe", or empty words
  such as heritage, UNESCO, site, history, culture, tourism, monument, famous, old, important, visit.
- Only facts you are confident about. If you know little about a record (a small museum), give
  fewer entries based on its name, type and description rather than guessing.
- Do not repeat the same record twice; do not skip any record; keep the record_id exactly.

Output: write ONE file, valid UTF-8 JSON, a list in the same order as the batch:
[{"record_id": "unesco-0", "words": {"en": ["..."], "fr": ["..."], "de": ["..."], "es": ["..."], "it": ["..."], "pt": ["..."], "nl": ["..."], "pl": ["..."]}}, ...]
Write it with a script or the Write tool in pieces if needed, then verify with
`python -c "import json; d=json.load(open(PATH, encoding='utf-8')); print(len(d))"` that it parses
and that the count equals the number of lines in your batch. Report only the count and the path.
