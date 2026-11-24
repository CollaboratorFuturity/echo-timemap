import type { ActiveJourney } from "./journeys";
import { FONT_UI, type PanelTheme } from "./panelTheme";

const year = (y: unknown) => (typeof y !== "number" ? "" : y < 0 ? `${-y} BCE` : `${y} CE`);

/** The stops of the journey being followed, in order; choosing one goes there. Shown in the side menu. */
export default function JourneyStops({ journey, onDetour, onGo, T }: {
  journey: ActiveJourney;
  onDetour: boolean; // the details panel shows a place that is not the current stop
  onGo: (index: number) => void;
  T: PanelTheme;
}) {
  return (
    <>
      <div style={{ margin: "0 0 6px", fontFamily: FONT_UI, fontSize: "0.8125rem", fontWeight: 600, color: T.text }}>{journey.query}</div>
      <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 2 }}>
        {journey.stops.map((s, i) => {
          const here = i === journey.index && !onDetour;
          return (
            <li key={s.record.id}>
              <button
                type="button"
                onClick={() => onGo(i)}
                aria-current={here ? "step" : undefined}
                style={{ display: "flex", alignItems: "baseline", gap: 7, width: "100%", minHeight: 26, padding: "4px 6px", border: "none", borderRadius: 6, background: here ? T.accentBg : "none", fontFamily: FONT_UI, fontSize: "0.6875rem", lineHeight: 1.4, textAlign: "left", color: here ? T.text : T.body, fontWeight: here ? 700 : 500, cursor: "pointer" }}
              >
                <span aria-hidden="true" style={{ flexShrink: 0, width: 14, color: T.accent, fontWeight: 700 }}>{i + 1}</span>
                <span style={{ flex: 1 }}>{s.record.n as string}</span>
                <span style={{ flexShrink: 0, color: T.muted, fontWeight: 500 }}>{year(s.record.sy)}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </>
  );
}
