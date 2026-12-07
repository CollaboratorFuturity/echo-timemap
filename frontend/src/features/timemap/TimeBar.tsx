import { useEffect, useMemo, useRef } from "react";
import { Chevron } from "./Icons";
import { fy, pct, YEAR_MAX, YEAR_MIN, type Rec } from "./records";

const ERAS: [string, number][] = [["Antiquity", -3000], ["Classical", -500], ["Medieval", 1000], ["Renaissance", 1500], ["Industrial", 1850], ["Now", 2025]];
const TICKS: [number, string][] = [[-3000, "3000 BCE"], [-1000, "1000 BCE"], [1, "1"], [1000, "1000"], [1500, "1500"], [2000, "2000"]];
const BINS = 70;
const KEY_STEP: Record<string, number> = { ArrowLeft: -10, ArrowDown: -10, ArrowRight: 10, ArrowUp: 10, PageDown: -100, PageUp: 100 };

/**
 * The time bar: play, the sweep year, the eras, and a track that folds away.
 * The track is a slider; during a journey it shows a marker for each stop.
 */
export default function TimeBar({ year, playing, open, shown, begun, stops, currentStop, onYear, onPlay, onToggle }: {
  year: number;
  playing: boolean;
  open: boolean;
  shown: Rec[]; // the site records the filters allow, for the histogram
  begun: number; // how many of them have begun by `year`
  stops: (number | null | undefined)[]; // start years of the journey's stops
  currentStop: number;
  onYear: (year: number) => void; // also stops the sweep
  onPlay: () => void;
  onToggle: () => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const seeking = useRef(false);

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
      onYear(Math.round(YEAR_MIN + Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (YEAR_MAX - YEAR_MIN)));
    };
    const stop = () => { seeking.current = false; };
    window.addEventListener("pointermove", seek);
    window.addEventListener("pointerup", stop);
    return () => {
      window.removeEventListener("pointermove", seek);
      window.removeEventListener("pointerup", stop);
    };
  }, [onYear]);

  const onKey = (e: React.KeyboardEvent) => {
    const step = KEY_STEP[e.key];
    const to = e.key === "Home" ? YEAR_MIN : e.key === "End" ? YEAR_MAX : step ? year + step : null;
    if (to == null) return;
    e.preventDefault();
    onYear(Math.max(YEAR_MIN, Math.min(YEAR_MAX, to)));
  };

  const at = pct(year) + "%";
  return (
    <div className={`time${open ? "" : " min"}`} id="tm-time">
      <div className="trow">
        <button className="play" type="button" onClick={onPlay} aria-pressed={playing} aria-label={playing ? "Pause the time sweep" : "Play the time sweep"}>
          <span aria-hidden="true">{playing ? "❚❚" : "▶"}</span>
        </button>
        <div className="yr">
          <b>{fy(year)}</b>
          <span>Sweep year · {begun} of {shown.length} sites begun</span>
        </div>
        <div className="eras" role="group" aria-label="Jump to era">
          {ERAS.map(([name, y]) => (
            <button key={name} className="era" type="button" onClick={() => onYear(y)} aria-pressed={Math.abs(year - y) < 60}>{name}</button>
          ))}
        </div>
        <button className="tbtn" type="button" onClick={onToggle} aria-expanded={open} aria-controls="tm-track">
          <span>{open ? "Hide" : "Timeline"}</span>
          <Chevron className="" />
        </button>
      </div>
      {open && (
        <div
          className="track"
          id="tm-track"
          ref={trackRef}
          role="slider"
          tabIndex={0}
          aria-label="Sweep year"
          aria-valuemin={YEAR_MIN}
          aria-valuemax={YEAR_MAX}
          aria-valuenow={year}
          aria-valuetext={fy(year)}
          onKeyDown={onKey}
          onPointerDown={e => {
            seeking.current = true;
            const r = e.currentTarget.getBoundingClientRect();
            onYear(Math.round(YEAR_MIN + Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (YEAR_MAX - YEAR_MIN)));
          }}
        >
          <div className="bars" aria-hidden="true">{bars.map((h, i) => <i key={i} style={{ height: h + "%" }} />)}</div>
          <div className="base" />
          <div className="fill" style={{ width: at }} />
          {stops.map((y, i) => y != null && <i key={i} className={`tk${i === currentStop ? " here" : ""}`} aria-hidden="true" style={{ left: pct(y) + "%" }} />)}
          <div className="thumb" style={{ left: at }} />
          <div className="ticks" aria-hidden="true">
            {TICKS.map(([y, label], i) => (
              <span key={y} style={{ left: pct(y) + "%", transform: i === 0 ? "none" : i === TICKS.length - 1 ? "translateX(-100%)" : undefined }}>{label}</span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
