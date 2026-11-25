"""Measure journey search against a fixed list of queries with known good answers.

Usage (backend container running):
    make search-check
    python scripts/check_search.py [base URL, default http://localhost:8000] [queries file]

Two lists exist. search_queries.json is the one search was tuned against. search_queries_holdout.json
(make search-check-holdout) holds queries nobody tuned against: do not adjust search to make one of
them pass, or the list stops telling how unseen queries do; add new queries to it instead.

Each query in scripts/search_queries.json lists places that belong in its journey
("expect") and how many of them a good journey should contain ("need"). A query
with an empty list is nonsense and should return no stops. The script prints, per
query, how many expected places were among the stops and which stops were not
expected, then totals. Run it before and after a change to search to see the effect.

"Other" stops are not necessarily wrong: the expected lists are not complete. A query may also
name the place its journey must start with ("first"). Stops the server marks as related (added to
complete a journey with fewer than 3 matches) are counted apart.
"""

import json
import sys
from pathlib import Path

import httpx

QUERIES = Path(__file__).with_name("search_queries.json")


def main() -> None:
    base = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000"
    queries = json.loads((Path(sys.argv[2]) if len(sys.argv) > 2 else QUERIES).read_text(encoding="utf-8"))
    passed = hits = other = 0
    with httpx.Client(base_url=base, timeout=60) as client:
        for query in queries:
            response = client.post("/api/v1/journeys", json={"q": query["q"]})
            response.raise_for_status()
            stops = response.json()["stops"]
            names = [stop["record"]["n"] for stop in stops]
            related = sum(stop.get("via") == "related" for stop in stops)
            expected = [name for name in names if any(part in name for part in query["expect"])]
            # Stops added as "related" are labeled as such to the visitor, so they do not count against a query.
            unexpected = [stop["record"]["n"] for stop in stops if stop["record"]["n"] not in expected and stop.get("via") != "related"]
            ok = not names if not query["expect"] else len(expected) >= query["need"]
            if "first" in query:
                ok = ok and bool(names) and query["first"] in names[0]
            passed += ok
            hits += len(expected)
            other += len(unexpected)
            print(f"{'PASS' if ok else 'FAIL'} [{query['lang']}] {query['q']}: {len(expected)} expected of {len(names)} stops"
                  f" (need {query['need']})" + (f", {related} related" if related else "")
                  + (f" | other: {'; '.join(n[:40] for n in unexpected)}" if unexpected else ""))
    print(f"\nqueries passed {passed}/{len(queries)} | expected stops {hits} | other stops {other}")


if __name__ == "__main__":
    main()
