import { useEffect, useState } from "react";
import type { ActiveJourney } from "./journeys";
import { FONT_UI, type PanelTheme } from "./panelTheme";
import { relatedSentence } from "./recordExtras";

const AUTO_ADVANCE_MS = 8000; // time on each stop while playing

const year = (y: unknown) => (typeof y !== "number" ? "" : y < 0 ? `${-y} BCE` : `${y} CE`);

/**
 * The journey strip at the top of the details panel: where the visitor is on the path,
 * what links this stop to the next, Previous / Play / Next, and the list of stops.
 * `onDetour` is true while the panel shows a place that is not the current stop.
 */
export default function JourneyBar({ journey, onDetour, onGo, onEnd, T }: {
  journey: ActiveJourney;
  onDetour: boolean;
  onGo: (index: number) => void;
  onEnd: () => void;
  T: PanelTheme;
}) {
  const [playing, setPlaying] = useState(false);
  const { stops, index } = journey;
  const last = stops.length - 1;
  const stop = stops[index];

  // While playing, move on after a pause; stop at the end or when the visitor takes a detour.
  useEffect(() => {
    if (!playing) return;
    if (onDetour || index >= last) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => onGo(index + 1), AUTO_ADVANCE_MS);
    return () => window.clearTimeout(timer);
  }, [playing, onDetour, index, last, onGo]);

  const btn: React.CSSProperties = { flex: 1, minHeight: 30, padding: "6px 8px", borderRadius: 6, border: "1px solid " + T.border2, background: T.btnBg, color: T.body, font: "inherit", fontFamily: FONT_UI, fontSize: "0.75rem", cursor: "pointer" };
  const off: React.CSSProperties = { opacity: 0.45, cursor: "default" };

  return (
    <section aria-label={`Journey: ${journey.query}`} style={{ padding: "12px 20px 13px", background: T.accentBg, borderBottom: "1px solid " + T.border }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}>
        <div style={{ fontSize: "0.5625rem", textTransform: "uppercase", letterSpacing: "0.1em", color: T.muted }}>Journey</div>
        <button type="button" onClick={onEnd} style={{ padding: 0, border: "none", background: "none", font: "inherit", fontFamily: FONT_UI, fontSize: "0.6875rem", color: T.muted, textDecoration: "underline", cursor: "pointer" }}>
          End journey
        </button>
      </div>
      <div style={{ margin: "2px 0 8px", fontSize: "0.875rem", fontWeight: 600, color: T.text }}>{journey.query}</div>

      {onDetour ? (
        <button type="button" onClick={() => onGo(index)} style={{ ...btn, width: "100%", color: T.accent, borderColor: T.accentDim }}>
          {`← Back to stop ${index + 1}: ${stop.record.n}`}
        </button>
      ) : (
        <>
          <div aria-live="polite" style={{ fontSize: "0.75rem", color: T.body, marginBottom: 8 }}>
            {`Stop ${index + 1} of ${stops.length}`}
            {stop.next && (
              <span style={{ display: "block", marginTop: 3, color: T.muted, lineHeight: 1.5 }}>
                Next: <b style={{ color: T.body, fontWeight: 600 }}>{stop.next.n}</b>. {relatedSentence(stop.next)}
              </span>
            )}
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            <button type="button" onClick={() => onGo(index - 1)} disabled={index === 0} style={{ ...btn, ...(index === 0 ? off : null) }}>
              Previous
            </button>
            <button type="button" onClick={() => setPlaying(p => !p)} disabled={index >= last} aria-pressed={playing} style={{ ...btn, ...(index >= last ? off : null), color: T.accent, borderColor: T.accentDim }}>
              {playing ? "Pause" : "Play"}
            </button>
            <button type="button" onClick={() => onGo(index + 1)} disabled={index >= last} style={{ ...btn, ...(index >= last ? off : null) }}>
              Next
            </button>
          </div>
        </>
      )}

      <ol style={{ listStyle: "none", margin: "10px 0 0", padding: 0, display: "flex", flexDirection: "column", gap: 2 }}>
        {stops.map((s, i) => {
          const here = i === index && !onDetour;
          return (
            <li key={s.record.id}>
              <button
                type="button"
                onClick={() => onGo(i)}
                aria-current={here ? "step" : undefined}
                style={{ display: "flex", alignItems: "baseline", gap: 7, width: "100%", minHeight: 24, padding: "3px 6px", border: "none", borderRadius: 5, background: here ? T.btnBg : "none", font: "inherit", fontFamily: FONT_UI, fontSize: "0.6875rem", lineHeight: 1.4, textAlign: "left", color: here ? T.text : T.muted, fontWeight: here ? 600 : 400, cursor: "pointer" }}
              >
                <span aria-hidden="true" style={{ flexShrink: 0, width: 14, color: T.accent, fontWeight: 700 }}>{i + 1}</span>
                <span style={{ flex: 1 }}>{s.record.n as string}</span>
                <span style={{ flexShrink: 0 }}>{year(s.record.sy)}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
