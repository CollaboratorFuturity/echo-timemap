import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { trapTab } from "./focusTrap";

export interface TutorialTip {
  target: string; // id of the element the tip points at
  side: "center" | "top" | "right" | "left"; // where the card sits relative to it
  title: string;
  text: string;
}

const CARD_WIDTH = 310;
const GAP = 16;
const PAD = 6; // the spotlight sits this far inside the element's edges
const SETTLE_MS = 180; // the page counts as settled when the first element has kept its place this long
const SETTLE_MAX_MS = 1500; // never wait longer than this

interface Layout {
  spot: { left: number; top: number; width: number; height: number };
  card: { left: number; top: number };
}

/**
 * Tips shown one at a time, each with a spotlight on the part of the page it explains.
 * Tips whose element is not on the page are left out. Escape or Skip ends the tutorial.
 */
export default function Tutorial({ tips, onDone }: { tips: TutorialTip[]; onDone: () => void }) {
  // Decided after the first paint: the panels the tips point at are rendered together with this component.
  const [shown, setShown] = useState<TutorialTip[] | null>(null);
  const [index, setIndex] = useState(0);
  const [layout, setLayout] = useState<Layout | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const tip = shown?.[index];

  const place = useCallback(() => {
    const el = tip && document.getElementById(tip.target);
    if (!el) return;
    const r = el.getBoundingClientRect(), height = cardRef.current?.offsetHeight || 190;
    let left: number, top: number;
    if (tip.side === "right") { left = r.right + GAP; top = r.top + 40; }
    else if (tip.side === "left") { left = r.left - CARD_WIDTH - GAP; top = r.top + 60; }
    else if (tip.side === "top") { left = r.left + r.width / 2 - CARD_WIDTH / 2; top = r.top - height - GAP; }
    else { left = r.left + r.width / 2 - CARD_WIDTH / 2; top = r.top + r.height / 2 - height / 2; }
    setLayout({
      spot: { left: r.left + PAD, top: r.top + PAD, width: r.width - PAD * 2, height: r.height - PAD * 2 },
      card: { left: Math.max(12, Math.min(window.innerWidth - CARD_WIDTH - 12, left)), top: Math.max(12, Math.min(window.innerHeight - height - 12, top)) },
    });
  }, [tip]);

  useLayoutEffect(() => {
    const present = tips.filter(t => document.getElementById(t.target));
    if (present.length) setShown(present);
    else onDone();
    // The tips are fixed for one run of the tutorial.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // The tutorial opens while the side menu, the timeline and the details panel are still sliding into
  // place. The spotlight waits until the first tip's element has stopped moving, then closes in on it
  // once, instead of following every intermediate size.
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const el = shown && document.getElementById(shown[0].target);
    if (!el) return;
    let frame = 0, lastRect = "", stableSince = performance.now();
    const started = stableSince;
    const check = (now: number) => {
      const r = el.getBoundingClientRect(), rect = `${r.left},${r.top},${r.width},${r.height}`;
      if (rect !== lastRect) { lastRect = rect; stableSince = now; }
      if (now - stableSince >= SETTLE_MS || now - started >= SETTLE_MAX_MS) setSettled(true);
      else frame = requestAnimationFrame(check);
    };
    frame = requestAnimationFrame(check);
    return () => cancelAnimationFrame(frame);
  }, [shown]);

  useLayoutEffect(() => {
    if (settled) place();
  }, [settled, place]);
  useEffect(() => {
    if (!settled) return;
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [settled, place]);
  useEffect(() => {
    nextRef.current?.focus();
  }, [index, layout]);

  if (!tip || !shown) return null;
  const last = index === shown.length - 1;

  return (
    <>
      <div className="block" />
      {/* Until the page has settled the spotlight covers the whole window (nothing is dimmed); then it closes in. */}
      <div className="spot" aria-hidden="true" style={layout ? layout.spot : { left: 0, top: 0, width: "100vw", height: "100vh" }} />
      <div
        className="coach"
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tm-tip-title"
        aria-describedby="tm-tip-text"
        onKeyDown={e => {
          if (e.key === "Escape") onDone();
          trapTab(e);
        }}
        style={{ visibility: layout ? "visible" : "hidden", ...(layout ? layout.card : { left: 0, top: 0 }) }}
      >
        <div className="n">{`Tip ${index + 1} of ${shown.length}`}</div>
        <h2 id="tm-tip-title">{tip.title}</h2>
        <p id="tm-tip-text">{tip.text}</p>
        <div className="cr">
          <span className="dots" aria-hidden="true">{shown.map((t, i) => <i key={t.target} className={i === index ? "on" : ""} />)}</span>
          {!last && <button className="btn" type="button" onClick={onDone}>Skip</button>}
          <button className="btn go" type="button" ref={nextRef} onClick={() => (last ? onDone() : setIndex(index + 1))}>{last ? "Start" : "Next"}</button>
        </div>
      </div>
    </>
  );
}
