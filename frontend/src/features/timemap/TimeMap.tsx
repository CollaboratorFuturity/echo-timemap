/*
 * The TimeMap page: header, side menu, map, time bar and details panel.
 *
 * This component holds the page's state (filters, year, selection, journey) and
 * passes it down. The map itself is in flatMap.js behind MapStage; the pieces of
 * the interface are the components imported below. The data (SOURCES, RECORDS …)
 * is loaded by TimeMapPage before this component mounts.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { POINT_RECORDS, RECORDS, SITE_RECORDS, SOURCES } from "./data";
import DetailsPanel from "./DetailsPanel";
import Header from "./Header";
import HelpDialog from "./HelpDialog";
import JourneyStart from "./JourneyStart";
import { matchedStops, stopYear, type ActiveJourney, type JourneyResult } from "./journeys";
import MapStage, { type StopLabel } from "./MapStage";
import { fy, isNatural, LAYERS, YEAR_MAX, YEAR_MIN, type Rec } from "./records";
import SideMenu from "./SideMenu";
import SitesTable from "./SitesTable";
import TimeBar from "./TimeBar";
import { storedTheme, storeTheme } from "./theme";
import Tutorial, { type TutorialTip } from "./Tutorial";
import WelcomeCard from "./WelcomeCard";

const WELCOME_KEY = "tm-journey-welcome"; // the welcome card shows once per browser session
const WELCOME_DELAY_MS = 10; // the visitor sees the map first
const TUTORIAL_KEY = "tm-tutorial"; // the tutorial runs by itself once per browser; the help dialog can replay it

const ALL_LAYERS = Object.keys(LAYERS);
const reducedMotion = () => typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function stored(storage: () => Storage, key: string): string | null {
  try { return storage().getItem(key); } catch { return null; }
}
function store(storage: () => Storage, key: string, value: string): void {
  try { storage().setItem(key, value); } catch { /* storage unavailable */ }
}
const local = () => localStorage, session = () => sessionStorage;

const TIPS = (journey: ActiveJourney): TutorialTip[] => [
  { target: "tm-map", side: "center", title: "Your journey is on the map", text: journey.story
      ? `“${journey.query}” has ${journey.stops.length} stops, chosen and put in order by hand. The numbered path is the order you will visit them. The map still moves as always: click any pin, drag to move, scroll to zoom.`
      : matchedStops(journey.stops) < journey.stops.length
      ? `Only ${matchedStops(journey.stops)} of these places matches “${journey.query}” directly; the others are related to it. The numbered path is the order you will visit them. The map still moves as always: click any pin, drag to move, scroll to zoom.`
      : `We found ${journey.matches} places for “${journey.query}” and picked ${journey.stops.length}. The numbered path is the order you will visit them, oldest first. The map still moves as always: click any pin, drag to move, scroll to zoom.` },
  { target: "tm-time", side: "top", title: "Time travels with you", text: "The time bar slides to the year each place began. The small markers are your stops. Drag it whenever you like to see what existed when." },
  { target: "tm-side", side: "right", title: "Your stops and the usual filters", text: "Your stops are listed at the top of the side menu. Search and filters still work if you want to wander off the path." },
  { target: "tm-details", side: "left", title: "A story at every stop", text: journey.story
      ? "Why the place is in the story, photos, a short description, a few facts and the way to the next stop. Use Next, or let it play by itself."
      : "Photos, a short story, a few facts and the reason the next stop follows. Use Next, or let it play by itself." },
];

// Shown to a visitor who chooses to explore: the two controls, with nothing about journeys.
const EXPLORE_TIPS: TutorialTip[] = [
  { target: "tm-side", side: "right", title: "Choose what you see", text: "Switch data sources on or off. UNESCO World Heritage sites start switched off. You can also search, pick a country or filter by heritage layer." },
  { target: "tm-time", side: "top", title: "Travel through time", text: "Drag the timeline or press play: a dot stays small and faded until the year its place began. The bars and the count cover UNESCO sites, so switch those on to fill them." },
];

export default function TimeMap({ revealed = true }: { revealed?: boolean }) { // revealed: the splash screen over the map is gone
  const [theme, setTheme] = useState(storedTheme);
  const [sideOpen, setSideOpen] = useState(false); // the page opens on the map alone
  const [search, setSearch] = useState("");
  const [country, setCountry] = useState("All");
  const [sourcesOn, setSourcesOn] = useState(() => new Set(Object.keys(SOURCES).filter(k => SOURCES[k].defaultOn)));
  const [layersOn, setLayersOn] = useState(() => new Set(ALL_LAYERS));
  const [year, setYear] = useState(YEAR_MAX);
  const [from, setFrom] = useState(YEAR_MIN); // start of the span on the timeline; YEAR_MIN = from the beginning
  const [playing, setPlaying] = useState(false);
  const [timeOpen, setTimeOpen] = useState(false);
  const [selected, setSelected] = useState<Rec | null>(null);
  const [journey, setJourney] = useState<ActiveJourney | null>(null);
  const [welcomeDue, setWelcomeDue] = useState(() => stored(session, WELCOME_KEY) !== "seen");
  const [welcomeUp, setWelcomeUp] = useState(false);
  const [sourcesChosen, setSourcesChosen] = useState(false); // the visitor has switched a data source on or off
  const [startOpen, setStartOpen] = useState(false); // the journey search card
  const [helpOpen, setHelpOpen] = useState(false);
  const [tutorial, setTutorial] = useState(false);
  const [exploreTour, setExploreTour] = useState(false);
  const [offerTutorial, setOfferTutorial] = useState(false); // the journey search card was opened from the help dialog
  const askRef = useRef<HTMLButtonElement>(null), helpRef = useRef<HTMLButtonElement>(null);
  const journeyRef = useRef(journey);
  journeyRef.current = journey;

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    storeTheme(next);
    setTheme(next);
  };

  // ---- the year: set directly, glided to (when a stop is shown), or swept by Play ----
  // The timeline shows a span: sites that began between `from` and `year`. A glide or Play starts the span
  // at the beginning again; the handles and the era buttons set it.
  const glide = useRef(0), yearRef = useRef(year), fromRef = useRef(from);
  yearRef.current = year;
  fromRef.current = from;
  const setYearNow = useCallback((y: number) => {
    cancelAnimationFrame(glide.current);
    setPlaying(false);
    setYear(Math.round(Math.max(fromRef.current, Math.min(YEAR_MAX, y))));
  }, []);
  const setFromNow = useCallback((y: number) => {
    cancelAnimationFrame(glide.current);
    setPlaying(false);
    setFrom(Math.round(Math.max(YEAR_MIN, Math.min(yearRef.current, y))));
  }, []);
  const setSpan = useCallback((start: number, end: number) => {
    cancelAnimationFrame(glide.current);
    setPlaying(false);
    setFrom(start);
    setYear(end);
  }, []);
  const glideYear = useCallback((to: number, ms: number) => {
    cancelAnimationFrame(glide.current);
    setPlaying(false);
    setFrom(YEAR_MIN);
    const from = yearRef.current, t0 = performance.now(), target = Math.max(YEAR_MIN, Math.min(YEAR_MAX, to));
    if (reducedMotion()) { setYear(target); return; }
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / ms), e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      setYear(Math.round(from + (target - from) * e));
      if (t < 1) glide.current = requestAnimationFrame(step);
    };
    glide.current = requestAnimationFrame(step);
  }, []);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => setYear(y => {
      if (y >= YEAR_MAX) { setPlaying(false); return y; }
      return Math.min(YEAR_MAX, y + (y < 0 ? 40 : 12));
    }), 60);
    return () => window.clearInterval(timer);
  }, [playing]);
  const togglePlay = useCallback(() => {
    cancelAnimationFrame(glide.current);
    if (!playing) setFrom(YEAR_MIN);
    if (!playing && yearRef.current >= YEAR_MAX) setYear(YEAR_MIN);
    setPlaying(p => !p);
  }, [playing]);

  // ---- filters ----
  const passes = useCallback((r: Rec, layers: boolean) => {
    if (!sourcesOn.has(r.src)) return false;
    if (layers && SOURCES[r.src].kind === "site" && !layersOn.has(r.ht ?? "other")) return false;
    if (country !== "All" && r.c !== country) return false;
    const q = search.trim().toLowerCase();
    return !q || `${r.n} ${r.c} ${r.ci ?? ""} ${r.d ?? ""}`.toLowerCase().includes(q);
  }, [sourcesOn, layersOn, country, search]);
  const shownSites = useMemo(() => (SITE_RECORDS as Rec[]).filter(r => passes(r, true)), [passes]);
  const shownPoints = useMemo(() => (POINT_RECORDS as Rec[]).filter(r => passes(r, true)), [passes]);
  const visible = useMemo(() => new Set([...shownSites, ...shownPoints].map(r => r.id)), [shownSites, shownPoints]);
  const begun = useMemo(() => shownSites.filter(r => isNatural(r) || (r.sy != null && (from <= YEAR_MIN || r.sy >= from) && r.sy <= year)).length, [shownSites, from, year]);
  const span = from > YEAR_MIN ? `between ${fy(from)} and ${fy(year)}` : `by ${fy(year)}`;
  const layerCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    (SITE_RECORDS as Rec[]).forEach(r => { if (passes(r, false)) counts[r.ht ?? "other"] = (counts[r.ht ?? "other"] ?? 0) + 1; });
    return counts;
  }, [passes]);
  const sourceCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    (RECORDS as Rec[]).forEach(r => { if (country === "All" || r.c === country) counts[r.src] = (counts[r.src] ?? 0) + 1; });
    return counts;
  }, [country]);
  // Countries with how many records each has in the sources that are switched on.
  const countries = useMemo(() => {
    const counts: Record<string, number> = {};
    let total = 0;
    (RECORDS as Rec[]).forEach(r => { if (sourcesOn.has(r.src)) { counts[r.c] = (counts[r.c] ?? 0) + 1; total++; } });
    const names = Object.keys(counts).sort();
    if (country !== "All" && !counts[country]) names.push(country); // the chosen country stays listed even when it has nothing to show
    return [{ value: "All", label: "All countries", count: total }, ...names.map(c => ({ value: c, label: c, count: counts[c] ?? 0 }))];
  }, [sourcesOn, country]);
  const toggle = (set: Set<string>, item: string) => { const next = new Set(set); if (next.has(item)) next.delete(item); else next.add(item); return next; };
  const journeyFilters = useMemo(() => ({
    sources: sourcesChosen ? [...sourcesOn] : null, layers: layersOn.size === ALL_LAYERS.length ? null : [...layersOn], country: country === "All" ? null : country,
  }), [sourcesChosen, sourcesOn, layersOn, country]);
  // Places a visitor is taken to must be on the map, so their data sources are switched on.
  const showSources = useCallback((records: Rec[]) => setSourcesOn(s => new Set([...s, ...records.map(r => r.src)])), []);

  // ---- journeys ----
  // A journey is a list of stops in order of start year. Showing a stop opens its details, moves the
  // map there and glides the timeline to its start year. Opening a place that is not a stop is a
  // detour: the journey stays, and the panel offers the way back.
  const mapRecord = useCallback((r: Rec) => (RECORDS as Rec[]).find(x => x.id === r.id) ?? r, []);
  const focusDetails = useCallback(() => requestAnimationFrame(() => document.getElementById("tm-details")?.focus()), []);
  const goToStop = useCallback((i: number) => {
    const j = journeyRef.current;
    if (!j || i < 0 || i >= j.stops.length) return;
    const record = mapRecord(j.stops[i].record), year = stopYear(j.stops[i]);
    setJourney({ ...j, index: i });
    setSelected(record);
    if (year != null) glideYear(year, 1600);
  }, [mapRecord, glideYear]);
  const dismissWelcome = useCallback(() => {
    setWelcomeDue(false);
    setWelcomeUp(false);
    store(session, WELCOME_KEY, "seen");
  }, []);
  // Opening the journey search, a place or the help dialog before the time is up cancels the greeting.
  useEffect(() => {
    if (!welcomeDue || !revealed) return;
    const timer = window.setTimeout(() => setWelcomeUp(true), WELCOME_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [welcomeDue, revealed]);
  const ask = useCallback(() => { dismissWelcome(); setStartOpen(true); }, [dismissWelcome]);
  // Focus moves to the journey button, which is where the card says the journeys are.
  const closeWelcome = useCallback(() => { dismissWelcome(); askRef.current?.focus(); }, [dismissWelcome]);
  const explore = useCallback(() => { dismissWelcome(); setSideOpen(true); setTimeOpen(true); setExploreTour(true); }, [dismissWelcome]);
  const endExploreTour = useCallback(() => {
    setExploreTour(false);
    // Up to 980 px the side menu lies over the map (timemap.css), so there it closes again.
    if (typeof window.matchMedia === "function" && window.matchMedia("(max-width: 980px)").matches) setSideOpen(false);
    askRef.current?.focus();
  }, []);
  const closeStart = useCallback(() => {
    setStartOpen(false);
    setOfferTutorial(false);
    (offerTutorial ? helpRef : askRef).current?.focus(); // keyboard focus returns to the button that led to the card
  }, [offerTutorial]);
  const begin = useRef(0);
  const startJourney = useCallback((result: JourneyResult, showTutorial?: boolean) => {
    closeStart();
    showSources(result.stops.map(s => s.record));
    window.clearTimeout(begin.current);
    const next: ActiveJourney = { query: result.query, story: result.story, intro: result.intro, matches: result.matches, stops: result.stops, index: -1 };
    journeyRef.current = next;
    setJourney(next);
    setSelected(null);
    const first = stopYear(result.stops[0]);
    if (first != null) glideYear(first, 1200);
    if (showTutorial ?? stored(local, TUTORIAL_KEY) !== "seen") {
      // The tutorial points at the side menu and the timeline, so both are opened for it; it then starts the first stop.
      store(local, TUTORIAL_KEY, "seen");
      setSideOpen(true); setTimeOpen(true); setTutorial(true);
    } else {
      focusDetails();
      begin.current = window.setTimeout(() => goToStop(0), reducedMotion() ? 0 : 900);
    }
  }, [closeStart, showSources, glideYear, goToStop, focusDetails]);
  const endTutorial = useCallback(() => {
    setTutorial(false); setTimeOpen(false);
    goToStop(0);
    focusDetails();
  }, [goToStop, focusDetails]);
  const endJourney = useCallback(() => {
    window.clearTimeout(begin.current);
    setJourney(null); setSelected(null);
    glideYear(YEAR_MAX, 1000);
  }, [glideYear]);
  useEffect(() => () => window.clearTimeout(begin.current), []);

  // A place opened from the map, a note or the sites table: a stop of the journey moves the journey there.
  const open = useCallback((record: Rec) => {
    const j = journeyRef.current, i = j ? j.stops.findIndex(s => s.record.id === record.id) : -1;
    if (i >= 0) goToStop(i);
    else setSelected(record);
  }, [goToStop]);
  const openById = useCallback((id: string) => { const r = (RECORDS as Rec[]).find(x => x.id === id); if (r) { showSources([r]); open(r); } }, [showSources, open]);
  const known = useCallback((id: string) => (RECORDS as Rec[]).some(r => r.id === id), []);
  const pick = useCallback((record: Rec) => {
    if (!journeyRef.current && selected?.id === record.id) setSelected(null); // a second click on the open place closes it
    else open(record);
  }, [open, selected]);

  const stops = useMemo(() => (journey ? journey.stops.map(s => mapRecord(s.record)) : []), [journey?.stops, mapRecord]); // eslint-disable-line react-hooks/exhaustive-deps
  const atStop = Boolean(journey && selected && journey.index >= 0 && journey.stops[journey.index].record.id === selected.id);
  const arrived: StopLabel | null = atStop && journey ? { record: selected!, number: journey.index + 1, year: stopYear(journey.stops[journey.index]), image: journey.stops[journey.index].images?.[0] } : null;
  const tips = useMemo(() => (journey ? TIPS(journey) : []), [journey?.stops]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (selected || helpOpen) dismissWelcome(); }, [selected, helpOpen, dismissWelcome]);
  const closeHelp = useCallback(() => { setHelpOpen(false); helpRef.current?.focus(); }, []);
  const howTo = useCallback(() => { setHelpOpen(false); setOfferTutorial(true); setStartOpen(true); }, []);
  const mapLabel = `Map of ${shownSites.length} heritage sites${shownPoints.length ? ` and ${shownPoints.length} institutions` : ""} in Europe, ${begun} begun ${span}. Arrow keys move the map, plus and minus zoom. The sites table that follows lists every place shown.`;

  return (
    <div className="tm" lang="en" data-theme={theme}>
      <div className="sr" aria-live="polite">{`${begun} of ${shownSites.length} shown sites had begun ${span}`}</div>
      <Header
        sites={SITE_RECORDS.length} institutions={POINT_RECORDS.length} dark={theme === "dark"} sideOpen={sideOpen} helpOpen={helpOpen}
        askRef={askRef} helpRef={helpRef}
        onToggleSide={() => setSideOpen(o => !o)} onToggleTheme={toggleTheme}
        onToggleHelp={() => setHelpOpen(o => !o)} onAsk={ask}
      />
      <div className="main">
        <SideMenu
            open={sideOpen} journey={journey} onDetour={!atStop} onGoToStop={goToStop}
            search={search} onSearch={setSearch}
            country={country} countries={countries} onCountry={setCountry}
            sources={SOURCES} sourcesOn={sourcesOn} sourceCounts={sourceCounts} onToggleSource={id => { setSourcesChosen(true); setSourcesOn(s => toggle(s, id)); }}
            layersOn={layersOn} layerCounts={layerCounts} onToggleLayer={l => setLayersOn(s => toggle(s, l))} onAllLayers={on => setLayersOn(new Set(on ? ALL_LAYERS : []))}
        />
        <main className="center">
          <MapStage
            records={RECORDS as Rec[]} visible={visible} from={from} year={year} selected={selected?.id ?? null} focus={selected}
            stops={stops} stopIndex={atStop && journey ? journey.index : journey ? Math.max(-1, journey.index) : -1}
            arrived={arrived} theme={theme} label={mapLabel} onPick={pick}
          >
            <SitesTable sites={shownSites} points={shownPoints} onOpen={open} />
            {helpOpen && <HelpDialog onClose={closeHelp} onHowTo={howTo} />}
          </MapStage>
          <TimeBar
            from={from} year={year} playing={playing} open={timeOpen} shown={shownSites} begun={begun}
            stops={journey ? journey.stops.map(stopYear) : []} currentStop={journey?.index ?? -1}
            onYear={setYearNow} onFrom={setFromNow} onSpan={setSpan} onPlay={togglePlay} onToggle={() => setTimeOpen(o => !o)}
          />
        </main>
        {(selected || journey) && (
          <DetailsPanel
            record={selected} source={selected ? SOURCES[selected.src] : null} journey={journey} museums={POINT_RECORDS as Rec[]}
            known={known} onOpen={openById} onGo={goToStop} onEnd={endJourney}
            onClose={() => setSelected(null)} onAsk={ask}
          />
        )}
      </div>
      {welcomeUp && <WelcomeCard onJourney={ask} onExplore={explore} onClose={closeWelcome} />}
      {startOpen && <JourneyStart filters={journeyFilters} offerTutorial={offerTutorial} onStart={startJourney} onClose={closeStart} />}
      {tutorial && journey && <Tutorial tips={tips} onDone={endTutorial} />}
      {exploreTour && <Tutorial tips={EXPLORE_TIPS} onDone={endExploreTour} />}
    </div>
  );
}
