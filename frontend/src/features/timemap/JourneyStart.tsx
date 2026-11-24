import { useEffect, useRef, useState } from "react";
import { trapTab } from "./focusTrap";
import { createJourney, fetchThemes, type JourneyFilters, type JourneyResult } from "./journeys";
import { FONT_UI, type PanelTheme } from "./panelTheme";

type Status = "idle" | "loading" | "none" | "error";

/**
 * The welcome card: asks what the visitor would like to discover and starts a journey.
 * When too few places match, it says so and offers the preset themes.
 */
export default function JourneyStart({ filters, onStart, onClose, T }: {
  filters: JourneyFilters;
  onStart: (journey: JourneyResult) => void;
  onClose: () => void;
  T: PanelTheme;
}) {
  const [text, setText] = useState("");
  const [themes, setThemes] = useState<string[]>([]);
  const [status, setStatus] = useState<Status>("idle");
  const [asked, setAsked] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    let current = true;
    fetchThemes().then(list => current && setThemes(list)).catch(() => undefined); // the card works without themes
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
        if (result.stops.length) onStart(result);
        else {
          if (result.themes.length) setThemes(result.themes);
          setStatus("none");
        }
      })
      .catch(() => setStatus("error"));
  };

  const chip: React.CSSProperties = { minHeight: 28, padding: "5px 12px", borderRadius: 14, border: "1px solid " + T.border3, background: T.btnBg, color: T.body, font: "inherit", fontFamily: FONT_UI, fontSize: "0.75rem", cursor: "pointer" };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tm-journey-title"
      onKeyDown={e => {
        if (e.key === "Escape") onClose();
        trapTab(e);
        e.stopPropagation(); // typing here must not pan the map
      }}
      style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%,-50%)", width: 440, maxWidth: "calc(100% - 40px)", maxHeight: "calc(100% - 40px)", overflowY: "auto", background: T.popover, border: "1px solid " + T.accentDim, borderRadius: 12, padding: "20px 22px", zIndex: 25, boxShadow: "0 12px 48px rgba(0,0,0,0.5)", cursor: "auto" }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
        <h2 id="tm-journey-title" style={{ fontFamily: FONT_UI, fontSize: "1.25rem", lineHeight: 1.25, margin: 0, color: T.text }}>
          What would you like to discover?
        </h2>
        <button type="button" onClick={onClose} aria-label="Close and explore the map" style={{ background: "none", border: "none", color: T.strong, fontSize: "1.25rem", cursor: "pointer", minWidth: 28, minHeight: 28 }}>
          <span aria-hidden="true">{"×"}</span>
        </button>
      </div>
      <p style={{ margin: "8px 0 14px", fontSize: "0.8125rem", lineHeight: 1.6, color: T.muted }}>
        Name a theme, a period or a kind of place, in any language. The map picks up to 7 stops and walks you through them in order of time.
      </p>
      <form
        onSubmit={e => {
          e.preventDefault();
          start(text);
        }}
        style={{ display: "flex", gap: 8 }}
      >
        <label htmlFor="tm-journey-q" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>
          Your interest
        </label>
        <input
          id="tm-journey-q"
          ref={inputRef}
          value={text}
          maxLength={200}
          onChange={e => setText(e.target.value)}
          placeholder="Roman engineering, cathedrals, mining…"
          style={{ flex: 1, minWidth: 0, padding: "8px 11px", background: T.inputBg, border: "1px solid " + T.inputBorder, borderRadius: 7, color: T.text, font: "inherit", fontFamily: FONT_UI, fontSize: "0.8125rem" }}
        />
        <button type="submit" disabled={!text.trim() || status === "loading"} style={{ minHeight: 34, padding: "7px 16px", borderRadius: 7, border: "1px solid " + T.accent, background: T.accentBg, color: T.accent, font: "inherit", fontFamily: FONT_UI, fontSize: "0.8125rem", fontWeight: 600, cursor: "pointer", opacity: !text.trim() || status === "loading" ? 0.6 : 1 }}>
          Let's go
        </button>
      </form>

      <div role="status" style={{ minHeight: 20, margin: "10px 0 4px", fontSize: "0.75rem", lineHeight: 1.5, color: T.body }}>
        {status === "loading" && `Looking for places about “${asked}”…`}
        {status === "none" && `Not enough places match “${asked}” with the current filters. Try other words or one of these themes.`}
        {status === "error" && "The journey could not be built. Please try again."}
      </div>

      {themes.length > 0 && (
        <div role="group" aria-label="Themes" style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {themes.map(theme => (
            <button key={theme} type="button" onClick={() => start(theme)} style={chip}>
              {theme}
            </button>
          ))}
        </div>
      )}

      <button type="button" onClick={onClose} style={{ marginTop: 12, minHeight: 24, padding: 0, border: "none", background: "none", font: "inherit", fontFamily: FONT_UI, fontSize: "0.75rem", color: T.muted, textDecoration: "underline", cursor: "pointer" }}>
        or explore the map freely
      </button>
    </div>
  );
}
