import { useEffect, useState } from "react";
import type { ActiveJourney } from "./journeys";
import { FONT_UI, type PanelTheme } from "./panelTheme";
import { relatedSentence } from "./recordExtras";

const AUTO_ADVANCE_MS = 8000; // time on each stop while playing

/**
 * The journey strip at the top of the details panel: where the visitor is on the path,
 * what links this stop to the next, and Previous / Play / Next. The list of stops is in the side menu.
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
        <button type="button" onClick={onEnd} style={{ minHeight: 24, padding: 0, border: "none", background: "none", font: "inherit", fontFamily: FONT_UI, fontSize: "0.6875rem", color: T.muted, textDecoration: "underline", cursor: "pointer" }}>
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

    </section>
  );
}
