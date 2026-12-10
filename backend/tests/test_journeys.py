from dataclasses import dataclass

import pytest

from app.core.database import get_db
from app.main import app
from app.services import journeys, search
from app.services.seed import seed


@dataclass
class Rec:
    id: str
    name: str
    seq: int = 0
    country: str = "France"
    start_year: int | None = 1200


@pytest.fixture
async def seeded(client):
    gen = app.dependency_overrides[get_db]()
    session = await gen.__anext__()
    await seed(session)
    await gen.aclose()


async def _journey(client, **body):
    r = await client.post("/api/v1/journeys", json=body)
    assert r.status_code == 200, r.text
    return r.json()


# ---- words ----

def test_tokens_drop_accents_stopwords_and_plural_s():
    assert search.tokens("The Gothic cathédrales of Île-de-France") == ["gothic", "cathedrale", "ile", "france"]
    assert search.tokens("I am interested in mines and glass") == ["am", "mine", "glass"]
    assert search.tokens(None) == []


def test_tokens_make_ies_plurals_singular():
    # Without this, "old universities" could not find a "Historic university".
    assert search.tokens("universities libraries cities series") == ["university", "library", "city", "sery"]
    assert search.tokens("historic university") == ["historic", "university"]
    assert search.tokens("ties") == ["tie"]                        # too short for -ies: only the "s" goes


def test_a_theme_name_searches_its_stored_words():
    assert journeys.search_terms("Gothic cathedrals") == ["gothic", "cathedral"]
    assert "aqueduct" in journeys.search_terms("Roman engineering")
    assert journeys.search_terms("  castles  ") == ["castle"]


# ---- ranking ----

def test_rank_prefers_the_name_and_rare_words():
    docs = [
        (Rec("a", "Old Town"), "Old Town medieval castle market"),
        (Rec("b", "Castle Hill", seq=1), "Castle Hill medieval town"),
        (Rec("c", "Salt Works", seq=2), "Salt Works medieval town"),
    ]
    ranked = search.rank(["castle"], docs)
    assert [r.id for r, _ in ranked] == ["b", "a"]                 # in the name beats elsewhere; "c" does not match
    both = dict((r.id, score) for r, score in search.rank(["medieval", "salt"], docs))
    assert both["c"] > both["a"] == both["b"]                      # "salt" is rare, "medieval" is everywhere


def test_rank_puts_records_matching_more_query_words_first():
    docs = [
        (Rec("versailles", "Palace of Versailles"), "Palace of Versailles baroque royal palace"),
        (Rec("alhambra", "Alhambra", seq=1), "Alhambra Nasrid palace city moorish"),
        (Rec("mafra", "Royal Palace of Mafra", seq=2), "Royal Palace of Mafra baroque palace"),
    ]
    ranked = [r.id for r, _ in search.rank(["moorish", "palace"], docs)]
    assert ranked[0] == "alhambra"                                 # both words beat one word, even one in the name
    assert set(ranked[1:]) == {"versailles", "mafra"}


def test_long_words_match_by_prefix_short_words_whole():
    docs = [(Rec("a", "Industrial Landscape"), "Industrial Landscape"), (Rec("b", "Romanesque Church", seq=1), "Romanesque Church")]
    assert [r.id for r, _ in search.rank(["industr"], docs)] == ["a"]
    assert search.rank(["roman"], docs) == []                      # "roman" must not match "romanesque"


# ---- stop rules ----

def _ranked(*recs):
    return [(r, float(len(recs) - i)) for i, r in enumerate(recs)]


def test_stops_need_a_year_and_come_back_oldest_first():
    stops = journeys.pick_stops(_ranked(
        Rec("a", "A", country="Italy", start_year=1500), Rec("b", "B", country="Spain", start_year=None),
        Rec("c", "C", country="Greece", start_year=-400), Rec("d", "D", country="Malta", start_year=900)))
    assert [s.id for s in stops] == ["c", "d", "a"]


def test_at_most_two_stops_per_country_unless_one_country_is_chosen():
    french = [Rec(f"f{i}", f"F{i}", seq=i, start_year=1000 + i) for i in range(5)]
    assert [s.id for s in journeys.pick_stops(_ranked(*french))] == ["f0", "f1"]
    assert len(journeys.pick_stops(_ranked(*french), spread=False)) == 5


def test_a_journey_is_capped_and_ignores_repeated_names():
    many = [Rec(f"r{i}", f"Place {i}", seq=i, country=f"Country {i}", start_year=i) for i in range(12)]
    assert len(journeys.pick_stops(_ranked(*many))) == journeys.MAX_STOPS
    twins = [Rec("x", "Erzgebirge", country="Germany"), Rec("y", "Erzgebirge", country="Czechia"), Rec("z", "Other", country="Poland")]
    assert [s.id for s in journeys.pick_stops(_ranked(*twins))] == ["x", "z"]


# ---- API on the seed data ----

async def test_journey_for_a_theme_follows_every_rule(client, seeded):
    data = await _journey(client, q="Roman engineering")
    stops = data["stops"]
    assert journeys.MIN_STOPS <= len(stops) <= journeys.MAX_STOPS
    assert data["matches"] >= len(stops) and data["themes"] == []

    years = [s["record"]["sy"] for s in stops]
    assert years == sorted(years)
    countries = [s["record"]["c"] for s in stops]
    assert max(countries.count(c) for c in countries) <= journeys.MAX_PER_COUNTRY

    for stop, following in zip(stops, stops[1:]):
        assert stop["next"]["id"] == following["record"]["id"]
        assert stop["next"]["gap"] == following["record"]["sy"] - stop["record"]["sy"]
        assert stop["next"]["km"] >= 0
    assert "next" not in stops[-1]

    on_the_path = {s["record"]["id"] for s in stops}
    for stop in stops:
        assert len(stop["related"]) <= journeys.DETOURS_PER_STOP
        assert not on_the_path & {r["id"] for r in stop["related"]}


async def test_every_theme_gives_a_journey(client, seeded):
    themes = (await client.get("/api/v1/journeys/themes")).json()
    assert themes == list(journeys.THEMES)
    for theme in themes:
        assert len((await _journey(client, q=theme))["stops"]) >= journeys.MIN_STOPS, theme


async def test_filters_limit_what_can_be_a_stop(client, seeded):
    museums = await _journey(client, q="museum", sources=["nemo"])
    assert museums["stops"] and all(s["record"]["src"] == "nemo" for s in museums["stops"])

    religion = await _journey(client, q="cathedral church abbey", layers=["religion"])
    assert religion["stops"] and all(s["record"]["ht"] == "religion" for s in religion["stops"])

    france = await _journey(client, q="cathedral church abbey", country="France")
    assert len(france["stops"]) >= journeys.MIN_STOPS            # one country: the two-per-country rule is lifted
    assert all(s["record"]["c"] == "France" for s in france["stops"])


async def test_a_themes_words_never_name_a_place(client, seeded):
    # "salt" is a word of a few places' names; in a theme it is only one of the words that describe the subject.
    stops = (await _journey(client, q="Wine and farming"))["stops"]
    about = [s["record"]["n"] for s in stops if any(w in s["record"].get("d", "").lower() for w in ("wine", "vineyard"))]
    assert len(about) >= 3, [s["record"]["n"] for s in stops]


async def test_too_few_matches_returns_the_themes(client, seeded):
    data = await _journey(client, q="zzzzqqq")
    assert data == {"query": "zzzzqqq", "matches": 0, "stops": [], "themes": list(journeys.THEMES)}


async def test_query_is_validated(client, seeded):
    assert (await client.post("/api/v1/journeys", json={"q": ""})).status_code == 422
    assert (await client.post("/api/v1/journeys", json={"q": "x" * 201})).status_code == 422
    assert (await client.post("/api/v1/journeys", json={})).status_code == 422


# ---- distinctive words decide what matches; related places complete a short journey ----

def test_split_terms_tells_anchors_from_generic_words():
    texts = ["Works of Antoni Gaudí architecture", "Mudejar Architecture of Aragon architecture", "Roman architecture",
             "Old town urban", "Vineyard food", "Cathedral religion", "Mine technology", "Castle military", "Cave art", "Bridge technology", "Canal technology"]
    words = search.split_terms(["gaudi", "architecture", "zzzz"], [(t, t) for t in texts])
    assert words.anchors == ["gaudi"]           # in one record of eleven
    assert words.generic == ["architecture"]    # in three of eleven: more than a tenth
    assert words.named == ["gaudi"]             # a whole word of a record's name, in very few records
    assert words.required == ["gaudi"]
    # "zzzz" is in no record: in none of the three


def test_a_word_names_a_place_only_when_it_is_rare_and_in_a_name():
    documents = [("Works of Antoni Gaudí", "Works of Antoni Gaudí"), ("Venetian Works of Defence", "Venetian Works of Defence"),
                 ("The works of Jože Plečnik", "The works of Jože Plečnik"), ("Architectural Work of Le Corbusier", "Architectural Work of Le Corbusier"),
                 ("Semmering Railway", "Semmering Railway feat of civil engineering")] + [(f"Town {i}", f"Town {i} urban") for i in range(40)]
    words = search.split_terms(["gaudi", "work", "engineering"], documents)
    assert words.named == ["gaudi"]             # "work" is in four names: too many; "engineering" is in no name
    assert words.anchors == ["gaudi", "work", "engineering"]
    assert search.split_terms(["work"], documents).required == ["work"]      # without a named place, any anchor will do
    assert search.split_terms(["zzzz"], documents).required is None


def test_rank_with_must_ignores_records_that_only_share_a_generic_word():
    docs = [(Rec("gaudi", name="Works of Antoni Gaudí"), "Works of Antoni Gaudí architecture"),
            (Rec("mudejar", seq=1, name="Mudejar Architecture of Aragon"), "Mudejar Architecture of Aragon architecture")]
    assert [r.id for r, _ in search.rank(["gaudi", "architecture"], docs)] == ["gaudi", "mudejar"]
    assert [r.id for r, _ in search.rank(["gaudi", "architecture"], docs, must=["gaudi"])] == ["gaudi"]


def test_the_meaning_query_drops_generic_words_but_never_everything():
    assert search.without_generic("Gaudí architecture", ["architecture"]) == "Gaudí"
    assert search.without_generic("architecture", ["architecture"]) == "architecture"
    assert search.without_generic("cathédrales gothiques", []) == "cathédrales gothiques"


def test_articles_of_other_languages_are_not_search_words():
    assert search.tokens("Le Corbusier et la Renaissance") == ["corbusier", "renaissance"]


async def test_one_match_starts_the_journey_and_related_places_complete_it(client, seeded):
    r = await client.post("/api/v1/journeys", json={"q": "Gaudí architecture"})
    assert r.status_code == 200, r.text
    stops = r.json()["stops"]
    assert stops[0]["record"]["n"] == "Works of Antoni Gaudí" and stops[0]["via"] == "match"
    assert len(stops) == journeys.MIN_STOPS                                    # completed to a journey, not padded further
    assert all(s["via"] == "related" for s in stops[1:])                       # nothing else is about Gaudí

    related = (await client.get(f"/api/v1/records/{stops[0]['record']['id']}/related")).json()
    assert {s["record"]["id"] for s in stops[1:]} <= {x["id"] for x in related}     # and each comes from its links
    years = [s["record"]["sy"] for s in stops[1:]]
    assert years == sorted(years)


async def test_naming_a_place_keeps_out_records_that_share_another_word(client, seeded):
    for query in ("gaudí work", "works of Gaudi"):
        stops = (await client.post("/api/v1/journeys", json={"q": query})).json()["stops"]
        assert [s["record"]["n"] for s in stops if s["via"] == "match"] == ["Works of Antoni Gaudí"], query
        assert len(stops) >= journeys.MIN_STOPS                                # completed with related places


async def test_a_journey_with_enough_matches_has_no_related_stops(client, seeded):
    stops = (await client.post("/api/v1/journeys", json={"q": "Gothic cathedrals"})).json()["stops"]
    assert stops and all(s["via"] == "match" for s in stops)


# ---- hidden search words: topics in other languages, and other names ----

def test_the_glossary_gives_a_record_its_topics_in_other_languages(tmp_path):
    path = tmp_path / "glossary.json"
    path.write_text('{"about": "", "concepts": [{"en": ["monastery", "abbey"], "fr": ["monastère"], "de": ["Kloster"]},'
                    ' {"en": ["rock art"], "es": ["arte rupestre"]}]}', encoding="utf-8")
    glossary = search.load_glossary(path)
    assert search.keywords_for("The Abbey of Lorsch", glossary) == "monastère\nKloster"
    assert search.keywords_for("Prehistoric Rock Art Sites", glossary) == "arte rupestre"
    assert search.keywords_for("Art on a rock", glossary) == "arte rupestre"          # every word of a phrase, in any order
    assert search.keywords_for("Rock Drawings", glossary) is None                     # one word of a phrase is not enough
    assert search.load_glossary(tmp_path / "absent.json") == []


def test_other_names_are_loaded_per_record_and_searched_like_the_name(tmp_path):
    path = tmp_path / "names.json"
    path.write_text('[{"record_id": "a", "names": ["Kölner Dom", "Cathédrale de Cologne"]}]', encoding="utf-8")
    names = search.load_names(path)
    assert names == {"a": "Kölner Dom\nCathédrale de Cologne"}
    assert search.load_names(tmp_path / "absent.json") == {}
    assert search.searchable("text", None, None) == "text"
    assert search.searchable("text", "Kloster", "Kölner Dom") == "text Kloster Kölner Dom"
    assert search.all_names("Cologne Cathedral", None) == "Cologne Cathedral"

    docs = [(Rec("a", "Cologne Cathedral"), "Cologne Cathedral gothic Kölner Dom"), (Rec("b", "Speyer Cathedral", seq=1), "Speyer Cathedral Dom")]
    plain = dict((r.id, s) for r, s in search.rank(["dom"], docs))
    named = dict((r.id, s) for r, s in search.rank(["dom"], docs, names={"a": search.all_names("Cologne Cathedral", names["a"])}))
    assert plain["a"] == plain["b"] and named["a"] > named["b"]                       # "Dom" is in a name of "a" only

    others = [(f"Town {n}", f"Town {n} medieval") for n in range(20)]                 # enough records for one to be rare
    words = search.split_terms(["kolner"], [(search.all_names("Cologne Cathedral", names["a"]), docs[0][1]), ("Speyer Cathedral", docs[1][1])] + others)
    assert words.named == ["kolner"]                                                  # a name in another language names the place


async def test_a_topic_in_another_language_finds_the_same_places(client, seeded):
    for query in ("monastères", "Klöster", "monasterios"):
        stops = (await _journey(client, q=query))["stops"]
        assert stops and all(s["via"] == "match" for s in stops), query
        texts = [(s["record"]["n"] + " " + s["record"].get("d", "")).lower() for s in stops]
        about = [t for t in texts if any(word in t for word in ("monast", "abbey", "convent", "cistercian", "charterhouse"))]
        assert len(about) >= len(texts) - 1, (query, texts)                           # the places are monasteries


async def test_a_place_can_be_asked_for_by_its_name_in_another_language(client, seeded):
    stops = (await _journey(client, q="Kölner Dom"))["stops"]
    matches = [s["record"]["n"] for s in stops if s["via"] == "match"]
    assert matches == ["Cologne Cathedral"]
    assert len(stops) >= journeys.MIN_STOPS                                           # related places complete the journey


# ---- generated search words ----

def test_generated_words_are_loaded_per_record(tmp_path):
    path = tmp_path / "words.json"
    path.write_text('[{"record_id": "a", "words": {"en": ["lighthouse", "beacon"], "de": ["Leuchtturm"]}}]', encoding="utf-8")
    assert search.load_words(path) == {"a": "lighthouse\nbeacon\nLeuchtturm"}
    assert search.load_words(tmp_path / "absent.json") == {}


def test_generated_words_make_a_word_findable_but_never_generic():
    docs = [(f"Roman Site {n}", f"Roman Site {n} roman ruins") for n in range(2)] + [(f"Town {n}", f"Town {n} medieval") for n in range(18)]
    generated = ["roman empire leuchtturm"] * 10 + [None] * 10                      # "roman" generated for half the records
    words = search.split_terms(["roman", "leuchtturm"], docs, generated=generated)
    assert "roman" in words.anchors                                                # counted in the own texts: 2 of 20
    assert words.generic == ["leuchtturm"]                                         # in no own text: counted in the generated words
    assert search.split_terms(["leuchtturm"], docs).anchors == []                  # without them it is found nowhere


async def test_a_record_is_found_by_a_generated_word(client, seeded):
    for query in ("Leuchtturm", "Kopernik"):                                       # in no record's text, glossary or names
        stops = (await _journey(client, q=query))["stops"]
        assert [s for s in stops if s["via"] == "match"], query


# ---- why a stop matched ----

def test_matched_words_are_given_as_written_with_hidden_phrases_whole():
    text = "Historic Centre of Prague, Czech Republic"
    hidden = "Charles Bridge\nastronomical instruments\nastronomical clock"
    assert search.matched_phrases(["clock"], text, None, hidden) == ["astronomical clock"]
    assert search.matched_phrases(["astronomical", "clock"], text, hidden) == ["astronomical clock"]    # one phrase for both words
    assert search.matched_phrases(["prague", "bridge"], text, hidden) == ["Prague", "Charles Bridge"]   # the own text word by word
    assert search.matched_phrases(["zzzz"], text, hidden) == []


async def test_every_stop_says_why_it_matched(client, seeded):
    stops = (await _journey(client, q="clocks"))["stops"]
    assert stops and all(s["via"] == "match" for s in stops)
    assert all(s["matched"] and all("clock" in phrase.lower() for phrase in s["matched"]) for s in stops)
    assert "astronomical clock" in [phrase for s in stops for phrase in s["matched"]]


async def test_a_related_stop_names_no_matching_words(client, seeded):
    stops = (await _journey(client, q="Kölner Dom"))["stops"]
    assert [s["matched"] for s in stops if s["via"] == "match"] == [["Kölner Dom"]]
    assert all(s["matched"] == [] for s in stops if s["via"] == "related")
