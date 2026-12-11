import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { fetchTimemapData, setTimemapData } from "./data";
// The Immersive ECHO logo for dark backgrounds (see JourneyStart.tsx), served from this origin.
import logo from "./immersive-echo-logo.png";
import { storedTheme } from "./theme";
import "./timemap.css";

// Three.js and the map component load as a separate chunk, in parallel with the data.
const loadMap = () => import("./TimeMap");
const TimeMap = lazy(loadMap);

type Status = "loading" | "ready" | "error";

// The opening: a dark splash screen stays for at least SPLASH_MS (the first view of a browser session)
// or SPLASH_AGAIN_MS (later loads in the session), counted from the moment its texts start to come in. Then it
// leaves in SPLASH_FADE_MS: the texts go first, then the dark dissolves over the map (.splash.leaving in timemap.css).
// The welcome card of the map waits until the splash is gone.
const SPLASH_MS = 2800, SPLASH_AGAIN_MS = 1700, SPLASH_FADE_MS = 2300;
const MAP_SETTLE_MS = 200; // the map draws its first frames under the splash before the fade starts
// On the first view the map code is fetched only once the splash texts have come in (the longest delay plus
// duration of the transitions under .splash.in): loading it earlier keeps the browser too busy to draw them.
const SPLASH_ENTRANCE_MS = 1200;
const SPLASH_ASSETS_MS = 1500;
const SPLASH_KEY = "tm-splash";
const reducedMotion = () => typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function splashTime(): number {
  if (reducedMotion()) return 0;
  try {
    return sessionStorage.getItem(SPLASH_KEY) === "seen" ? SPLASH_AGAIN_MS : SPLASH_MS;
  } catch {
    return SPLASH_MS; // storage unavailable
  }
}

// The texts come in (class "in") only once the fonts and the logo are there and the browser can draw,
// so a first visit with nothing cached sees the same entrance as a reload. onBegin starts the clock.
function Splash({ leaving, onBegin }: { leaving: boolean; onBegin: () => void }) {
  const [shown, setShown] = useState(reducedMotion);
  const logoRef = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (shown) { onBegin(); return; }
    let current = true, frame = 0;
    const begin = () => {
      if (!current) return;
      current = false;
      window.clearTimeout(timer);
      frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => { setShown(true); onBegin(); }); });
    };
    const timer = window.setTimeout(begin, SPLASH_ASSETS_MS); // do not wait longer than this for fonts or the logo
    const fonts = document.fonts ? Promise.all([document.fonts.load("700 34px Montserrat"), document.fonts.load("400 14px Roboto")]) : Promise.resolve();
    const picture = logoRef.current?.decode?.().catch(() => undefined);
    Promise.all([fonts.catch(() => undefined), picture]).then(begin);
    return () => { current = false; window.clearTimeout(timer); cancelAnimationFrame(frame); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className={`tm splash${shown ? " in" : ""}${leaving ? " leaving" : ""}`} lang="en" data-theme="dark" style={{ ["--fade" as string]: `${SPLASH_FADE_MS}ms` }} aria-hidden={leaving || undefined}>
      <img ref={logoRef} src={logo} alt="Immersive ECHO" width={220} height={40} />
      <p className="name">5D TimeMap</p>
      <p className="line">Europe’s cultural heritage, through time</p>
      <i className="bar" aria-hidden="true" />
      {!leaving && <p className="sr" role="status">Loading the map…</p>}
    </div>
  );
}

export default function TimeMapPage() {
  const [status, setStatus] = useState<Status>("loading");
  const [error, setError] = useState("");
  const [splash, setSplash] = useState<"up" | "leaving" | "gone">("up");
  const [began, setBegan] = useState<number | null>(null); // when the splash texts started to come in
  const hold = useRef(splashTime());
  const begin = useCallback(() => setBegan(b => b ?? performance.now()), []);

  const load = useCallback(() => {
    if (began == null) return;
    let current = true, timer = 0;
    setStatus("loading");
    const entrance = hold.current >= SPLASH_ENTRANCE_MS ? Math.max(0, SPLASH_ENTRANCE_MS - (performance.now() - began)) : 0;
    const map = new Promise<void>(done => { timer = window.setTimeout(done, entrance); }).then(loadMap);
    Promise.all([fetchTimemapData(), map])
      .then(([payload]) => {
        if (!current) return;
        setTimemapData(payload);
        timer = window.setTimeout(() => setStatus("ready"), Math.max(0, hold.current - (performance.now() - began)));
      })
      .catch((e: unknown) => {
        if (!current) return;
        setError(e instanceof Error ? e.message : String(e));
        setStatus("error");
      });
    return () => { current = false; window.clearTimeout(timer); };
  }, [began]);

  useEffect(load, [load]);

  // The map is mounted under the splash; once it has drawn, the splash fades away and is removed.
  useEffect(() => {
    if (status !== "ready" || splash === "gone") return;
    try { sessionStorage.setItem(SPLASH_KEY, "seen"); } catch { /* storage unavailable */ }
    if (reducedMotion()) { setSplash("gone"); return; }
    const timer = window.setTimeout(() => setSplash(splash === "up" ? "leaving" : "gone"), splash === "up" ? MAP_SETTLE_MS : SPLASH_FADE_MS);
    return () => window.clearTimeout(timer);
  }, [status, splash]);

  if (status === "error")
    return (
      <main className="tm screen" lang="en" data-theme={storedTheme()}>
        <h1>5D TimeMap</h1>
        <div role="alert" style={{ textAlign: "center", maxWidth: 420 }}>
          <p style={{ marginBottom: 6 }}>The map data could not be loaded.</p>
          <p style={{ opacity: 0.85 }}>{error}</p>
        </div>
        <button className="btn" type="button" onClick={load}>Try again</button>
      </main>
    );
  return (
    <>
      {status === "ready" && (
        <Suspense fallback={null}>
          <TimeMap revealed={splash === "gone"} />
        </Suspense>
      )}
      {splash !== "gone" && <Splash leaving={splash === "leaving"} onBegin={begin} />}
    </>
  );
}
