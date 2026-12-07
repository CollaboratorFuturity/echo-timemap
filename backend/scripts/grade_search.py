"""Measure journey search by every stop: how many fit the query, how many do not.

Usage (backend container running):
    make search-graded
    python scripts/grade_search.py [base URL, default http://localhost:8000] [graded file]

check_search.py asks whether chosen places appear; this asks whether each stop belongs. The
queries and grades are in scripts/search_graded.json (its "about" line says how they were made).
Per query the script prints the grade of each stop in journey order (F fits, l loosely related,
x does not fit, ? not graded yet), then per set the totals. Stops the server marks as related
(added to complete a short journey) are counted apart: the interface labels them as such.

A stop with no grade is listed at the end. Grade it by the rules in the file and add it there,
or the totals leave it out. Do not tune search against the "check" set.
"""

import json
import sys
from collections import Counter
from pathlib import Path

import httpx

GRADED = Path(__file__).with_name("search_graded.json")
SYMBOL = {2: "F", 1: "l", 0: "x", None: "?"}


def main() -> None:
    base = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000"
    queries = json.loads((Path(sys.argv[2]) if len(sys.argv) > 2 else GRADED).read_text(encoding="utf-8"))["queries"]
    totals: dict[str, Counter] = {}
    ungraded: list[str] = []
    with httpx.Client(base_url=base, timeout=120) as client:
        for query in queries:
            response = client.post("/api/v1/journeys", json={"q": query["q"]})
            response.raise_for_status()
            grades = {place["id"]: place["grade"] for place in query["graded"]}
            total = totals.setdefault(query["set"], Counter())
            total["queries"] += 1
            stops = response.json()["stops"]
            total["no journey"] += not stops
            marks = []
            for stop in stops:
                grade = grades.get(stop["record"]["id"])
                kind = "related" if stop.get("via") == "related" else "match"
                marks.append(SYMBOL[grade] if kind == "match" else SYMBOL[grade].lower() + "r")
                if grade is None:
                    ungraded.append(f"[{query['set']}] {query['q']}: {stop['record']['id']} {stop['record']['n']}")
                    continue
                total[f"{kind} {grade}"] += 1
            print(f"[{query['set']}] [{query['lang']}] {query['q']}: {' '.join(marks) or 'no journey'}")

    print("\nF fits, l loosely related, x does not fit, ? not graded; r = a related place completing a short journey")
    for name, total in totals.items():
        graded = sum(total[f"{kind} {grade}"] for kind in ("match", "related") for grade in (0, 1, 2))
        fit = total["match 2"] + total["related 2"]
        wrong = total["match 0"] + total["related 0"]
        share = (lambda n: f"{100 * n / graded:.0f}%") if graded else (lambda n: "-")
        print(f"set {name}: {total['queries']} queries, {graded} graded stops | fit {fit} ({share(fit)}) | loose "
              f"{total['match 1'] + total['related 1']} | wrong {wrong} ({share(wrong)}) | of them related: fit "
              f"{total['related 2']}, wrong {total['related 0']} | no journey {total['no journey']}")
    if ungraded:
        print(f"\n{len(ungraded)} stops not graded yet (add them to scripts/search_graded.json):")
        print("\n".join(ungraded))


if __name__ == "__main__":
    main()
