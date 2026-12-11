import { useEffect, useRef, useState } from "react";
import { trapTab } from "./focusTrap";
// The Immersive ECHO logo for dark backgrounds, copied from the project's website repository
// (echoimmersive_web, public/logos/logo-horizontal-light.png) so it is served from this origin.
import logo from "./immersive-echo-logo.png";
import { createJourney, fetchStories, fetchStory, fetchThemes, type JourneyFilters, type JourneyResult, type StorySummary } from "./journeys";

type Status = "idle" | "loading" | "none" | "error";

// A color for each preset theme's chip; themes the server adds later get the default.
const THEME_COLORS: Record<string, string> = {
  "Roman engineering": "#F4C3AE", "Medieval trade": "#F4E3A8", "Gothic cathedrals": "#C6BEF0",
  "Industrial revolution": "#D6E5A0", "Prehistoric art": "#EBB5E4", "Wine and farming": "#E0CBAA",
};

/**
 * The journey search card: asks what the visitor would like to discover and starts a journey.
 * When too few places match, it says so and offers the preset themes.
 * Below the themes, curated stories: places chosen and ordered by hand. A story ignores the side-menu
 * filters, since it was put together as a whole.
 * Opened from the help dialog (offerTutorial), it also has a switch that replays the tutorial.
 */
export default function JourneyStart({ filters, offerTutorial, onStart, onClose }: {
  filters: JourneyFilters;
  offerTutorial: boolean;
  onStart: (journey: JourneyResult, showTutorial?: boolean) => void; // undefined: the switch was not offered
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const [themes, setThemes] = useState<string[]>([]);
  const [stories, setStories] = useState<StorySummary[]>([]);
  const [status, setStatus] = useState<Status>("idle");
  const [asked, setAsked] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const tutorialRef = useRef<HTMLInputElement>(null); // read when the journey arrives, so a late change counts

  useEffect(() => {
    inputRef.current?.focus();
    let current = true;
    fetchThemes().then(list => current && setThemes(list)).catch(() => undefined); // the card works without themes
    fetchStories().then(list => current && setStories(list.filter(s => s.stops > 0))).catch(() => undefined);
    return () => {
      current = false;
    };
  }, []);

  const start = (query: string) => {
    const q = query.trim();
    if (!q || status === "loading") return;
    setAsked(q);
    setStatus("loading");
    createJourney(q, filters)
      .then(result => {
        if (result.stops.length) onStart(result, tutorialRef.current?.checked);
        else {
          if (result.themes.length) setThemes(result.themes);
          setStatus("none");
        }
      })
      .catch(() => setStatus("error"));
  };
  const follow = (story: StorySummary) => {
    if (status === "loading") return;
    setAsked(story.title);
    setStatus("loading");
    fetchStory(story.id)
      .then(result => (result.stops.length ? onStart(result, tutorialRef.current?.checked) : setStatus("error")))
      .catch(() => setStatus("error"));
  };

  return (
    <div className="ask">
      <div
        className="askbox"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tm-ask-title"
        onKeyDown={e => {
          if (e.key === "Escape") onClose();
          trapTab(e);
        }}
      >
        <div className="askhero">
          <button className="askclose" type="button" onClick={onClose} aria-label="Close and explore the map"><span aria-hidden="true">×</span></button>
          <div className="top">
            <img src={logo} alt="Immersive ECHO" width={165} height={30} />
            <span className="tag">5D TimeMap</span>
          </div>
          <h2 id="tm-ask-title">What would you like to <em>discover?</em></h2>
          <p>Name a theme, a period or a kind of place, in any language. The map picks the stops and walks you through them, one story at a time.</p>
        </div>
        <div className="askbody">
          <form
            className="field"
            onSubmit={e => {
              e.preventDefault();
              start(text);
            }}
          >
            <input ref={inputRef} value={text} maxLength={200} onChange={e => setText(e.target.value)} placeholder="Roman engineering, cathedrals, mining…" aria-label="Your interest" autoComplete="off" />
            <button className="btn go" type="submit" disabled={!text.trim() || status === "loading"}>Let's go</button>
          </form>
          {themes.length > 0 && (
            <div className="chips" role="group" aria-label="Themes">
              {themes.map(theme => (
                <button key={theme} className="chip" type="button" onClick={() => start(theme)} style={{ ["--c" as string]: THEME_COLORS[theme] ?? "#EAD7F7" }}>
                  <i aria-hidden="true" />{theme}
                </button>
              ))}
            </div>
          )}
          {stories.length > 0 && (
            <section className="stories" aria-labelledby="tm-stories-title">
              <h3 className="kicker" id="tm-stories-title">Curated stories</h3>
              <ul>
                {stories.map(story => (
                  <li key={story.id}>
                    <button className="storycard" type="button" onClick={() => follow(story)}>
                      <b>{story.title}</b>
                      <span>{`${story.stops} stops, chosen by hand`}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {offerTutorial && (
            <label className="tutor">
              <input ref={tutorialRef} type="checkbox" role="switch" defaultChecked />
              Show the tutorial when the journey starts
            </label>
          )}
          <div className={`askmsg${status === "error" ? " bad" : ""}`} role="status">
            {status === "loading" && (stories.some(s => s.title === asked) ? `Opening “${asked}”…` : `Looking for places about “${asked}”…`)}
            {status === "none" && `Not enough places match “${asked}” with the current filters. Try other words or one of the themes.`}
            {status === "error" && "The journey could not be built. Please try again."}
          </div>
          <button className="skip" type="button" onClick={onClose}>or explore the map freely</button>
        </div>
      </div>
    </div>
  );
}
