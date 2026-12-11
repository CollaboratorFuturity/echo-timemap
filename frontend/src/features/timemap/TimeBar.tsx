import { useEffect, useMemo, useRef, useState } from "react";
import { Chevron } from "./Icons";
import { fy, pct, YEAR_MAX, YEAR_MIN, type Rec } from "./records";

const ERAS: [string, number][] = [["Antiquity", -3000], ["Classical", -500], ["Medieval", 1000], ["Renaissance", 1500], ["Industrial", 1850], ["Now", 2025]];
// An era ends the year before the next one starts, so a site is in one era only. "Now" has no span of its own;
// added to a span of eras it reaches the end of the timeline.
const eraEnd = (i: number) => (i < ERAS.length - 1 ? ERAS[i + 1][1] - 1 : null);
const reach = (i: number) => eraEnd(i) ?? YEAR_MAX;
const adds = (e: React.MouseEvent | React.KeyboardEvent) => e.shiftKey || e.metaKey || e.ctrlKey;
const TICKS: [number, string][] = [[-3000, "3000 BCE"], [-1000, "1000 BCE"], [1, "1"], [1000, "1000"], [1500, "1500"], [2000, "2000"]];
const BINS = 70;
const KEY_STEP: Record<string, number> = { ArrowLeft: -10, ArrowDown: -10, ArrowRight: 10, ArrowUp: 10, PageDown: -100, PageUp: 100 };

/**
 * The time bar: play, the sweep year, the eras, and a track that folds away.
 * The track shows a span with two handles, each a slider: the start (at the far left = from the beginning)
 * and the sweep year at its end. An era button pressed once shows everything up to the era's end;
 * pressed again it shows only that era, from its start to its end; a third press goes back.
 * With Shift, Cmd or Ctrl held, a press adds the era to the span, with any eras between, or takes out an era already in it. During a journey the track shows a marker for each stop.
 */
export default function TimeBar({ from, year, playing, open, shown, begun, stops, currentStop, onYear, onFrom, onSpan, onPlay, onToggle }: {
  from: number; // start of the span; YEAR_MIN = from the beginning
  year: number; // end of the span, the sweep year
  playing: boolean;
  open: boolean;
  shown: Rec[]; // the site records the filters allow, for the histogram
  begun: number; // how many of them have begun by `year`
  stops: (number | null | undefined)[]; // start years of the journey's stops
  currentStop: number;
  onYear: (year: number) => void; // moves the end; also stops the sweep
  onFrom: (year: number) => void; // moves the start
  onSpan: (from: number, to: number) => void;
  onPlay: () => void;
  onToggle: () => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const seeking = useRef<"start" | "end" | null>(null);

  const yearAt = (x: number, r: DOMRect) => Math.round(YEAR_MIN + Math.max(0, Math.min(1, (x - r.left) / r.width)) * (YEAR_MAX - YEAR_MIN));
  const spanned = from > YEAR_MIN;
  const binOf = (y: number) => Math.min(BINS - 1, Math.floor((pct(y) / 100) * BINS));

  const bars = useMemo(() => {
    const bins = new Array<number>(BINS).fill(0);
    shown.forEach(r => { if (r.sy != null) bins[Math.min(BINS - 1, Math.floor((pct(r.sy) / 100) * BINS))]++; });
    const max = Math.max(1, ...bins);
    return bins.map(v => Math.sqrt(v / max) * 100);
  }, [shown]);

  useEffect(() => {
    const seek = (e: PointerEvent) => {
      const r = trackRef.current?.getBoundingClientRect();
      if (!seeking.current || !r) return;
      (seeking.current === "start" ? onFrom : onYear)(yearAt(e.clientX, r));
    };
    const stop = () => { seeking.current = null; };
    window.addEventListener("pointermove", seek);
    window.addEventListener("pointerup", stop);
    return () => {
      window.removeEventListener("pointermove", seek);
      window.removeEventListener("pointerup", stop);
    };
  }, [onYear, onFrom]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keys move a handle within its range: the start between YEAR_MIN and the end, the end between the start and YEAR_MAX.
  const keyTo = (e: React.KeyboardEvent, value: number, min: number, max: number, set: (y: number) => void) => {
    const step = KEY_STEP[e.key];
    const to = e.key === "Home" ? min : e.key === "End" ? max : step ? value + step : null;
    if (to == null) return;
    e.preventDefault();
    set(Math.max(min, Math.min(max, to)));
  };

  // First press: everything from the beginning to the era's end ("upto"). Second press: only the era, its start
  // to its end ("only"). Third press: back to the first. "Now" has no end of its own: it shows everything.
  // `picked` remembers the eras chosen for an "only" span (first and last); it counts while the handles still sit
  // on their bounds, so dragging a handle away ends it. It also tells "only Antiquity" from "up to the end of
  // Antiquity", which are the same years.
  const [picked, setPicked] = useState<[number, number] | null>(null);
  const keyAdds = useRef(false);
  const live = picked && from === ERAS[picked[0]][1] && year === reach(picked[1]) ? picked : null;
  const uptoEra = !live && !spanned && year < YEAR_MAX ? ERAS.findIndex((_, i) => eraEnd(i) === year) : year === YEAR_MAX && !spanned ? ERAS.length - 1 : -1;
  const eraState = (i: number) => (live ? (i >= live[0] && i <= live[1] ? "only" : null) : i === uptoEra ? "upto" : null);
  const only = (a: number, b: number) => { setPicked([a, b]); onSpan(ERAS[a][1], reach(b)); };
  const upto = (i: number) => { setPicked(null); onSpan(YEAR_MIN, reach(i)); };
  const clear = () => { setPicked(null); onSpan(YEAR_MIN, YEAR_MAX); };
  // A modifier press on an era already chosen takes it out. The span has no gaps, so an era at either end
  // shrinks it, and one in the middle cuts it there, keeping the eras before.
  const remove = ([a, b]: [number, number], i: number) => {
    if (a === b) clear();
    else if (i === a) only(a + 1, b);
    else only(a, i - 1);
  };
  const pressEra = (i: number, add: boolean) => {
    if (add && live && i >= live[0] && i <= live[1]) remove(live, i);
    else if (add && live) only(Math.min(live[0], i), Math.max(live[1], i)); // grow the span of eras
    else if (add && uptoEra >= 0 && uptoEra < ERAS.length - 1) {
      if (i === uptoEra) clear(); // the era pressed once, taken out: the whole timeline
      else only(Math.min(uptoEra, i), Math.max(uptoEra, i)); // the era pressed once and this one, with any between
    }
    else if (add) only(i, i); // nothing chosen yet (the whole timeline): this era only
    // Without a modifier each button cycles on its own: from the beginning to its end, then only the era, then back.
    else if (eraState(i) === "upto" && eraEnd(i) != null) only(i, i);
    else upto(i);
  };

  const at = pct(year) + "%", start = pct(from) + "%";
  const inSpan = [binOf(from), binOf(year)];
  return (
    <div className={`time${open ? "" : " min"}`} id="tm-time">
      <div className="trow">
        <button className="play" type="button" onClick={onPlay} aria-pressed={playing} aria-label={playing ? "Pause the time sweep" : "Play the time sweep"}>
          <span aria-hidden="true">{playing ? "❚❚" : "▶"}</span>
        </button>
        <div className="yr">
          <b>{spanned ? `${fy(from)} – ${fy(year)}` : fy(year)}</b>
          <span>{spanned ? "Span" : "Sweep year"} · {shown.length ? `${begun} of ${shown.length} sites begun` : "no sites shown"}</span>
        </div>
        <div className="eras" role="group" aria-label="Jump to era. Press an era again to show only that era; hold Shift, Command or Control to add an era or take it out">
          {ERAS.map(([name], i) => {
            const state = eraState(i);
            return (
              <button
                key={name}
                className={`era${state === "only" ? " only" : ""}`}
                type="button"
                aria-pressed={state != null}
                // A click made with Enter or Space (detail 0) may not carry the modifier, so the key event's is used.
                onKeyDown={e => { keyAdds.current = adds(e); }}
                onClick={e => pressEra(i, adds(e) || (e.detail === 0 && keyAdds.current))}
                // On a Mac, Control with a click opens the context menu instead of clicking.
                onContextMenu={e => { if (e.ctrlKey) { e.preventDefault(); pressEra(i, true); } }}
              >
                {name}
                {state === "only" && <span className="sr">{`, shown: ${fy(from)} to ${fy(year)}`}</span>}
              </button>
            );
          })}
        </div>
        <button className="tbtn" type="button" onClick={onToggle} aria-expanded={open} aria-controls="tm-track">
          <span>{open ? "Hide" : "Timeline"}</span>
          <Chevron className="" />
        </button>
      </div>
      {open && (
        <div className="span">
        <div
          className="thumb start"
          role="slider"
          tabIndex={0}
          aria-label="Span start year"
          aria-valuemin={YEAR_MIN}
          aria-valuemax={year}
          aria-valuenow={from}
          aria-valuetext={from > YEAR_MIN ? fy(from) : `${fy(from)}, the beginning`}
          style={{ left: start }}
          onKeyDown={e => keyTo(e, from, YEAR_MIN, year, onFrom)}
          onPointerDown={e => { e.preventDefault(); e.currentTarget.focus(); seeking.current = "start"; }}
        />
        <div
          className="track"
          id="tm-track"
          ref={trackRef}
          role="slider"
          tabIndex={0}
          aria-label="Sweep year"
          aria-valuemin={from}
          aria-valuemax={YEAR_MAX}
          aria-valuenow={year}
          aria-valuetext={fy(year)}
          onKeyDown={e => keyTo(e, year, from, YEAR_MAX, onYear)}
          onPointerDown={e => {
            // A press moves the nearer handle; while the span starts at the beginning, always the end.
            const y = yearAt(e.clientX, e.currentTarget.getBoundingClientRect());
            seeking.current = spanned && Math.abs(y - from) < Math.abs(y - year) ? "start" : "end";
            (seeking.current === "start" ? onFrom : onYear)(y);
          }}
        >
          <div className="bars" aria-hidden="true">{bars.map((h, i) => <i key={i} className={spanned && (i < inSpan[0] || i > inSpan[1]) ? "out" : undefined} style={{ height: h + "%" }} />)}</div>
          <div className="base" />
          <div className="fill" style={{ left: start, width: `calc(${at} - ${start})` }} />
          {stops.map((y, i) => y != null && <i key={i} className={`tk${i === currentStop ? " here" : ""}`} aria-hidden="true" style={{ left: pct(y) + "%" }} />)}
          <div className="thumb" style={{ left: at }} />
          <div className="ticks" aria-hidden="true">
            {TICKS.map(([y, label], i) => (
              <span key={y} style={{ left: pct(y) + "%", transform: i === 0 ? "none" : i === TICKS.length - 1 ? "translateX(-100%)" : undefined }}>{label}</span>
            ))}
          </div>
        </div>
        </div>
      )}
    </div>
  );
}
