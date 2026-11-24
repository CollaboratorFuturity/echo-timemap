import { FONT_UI, type PanelTheme } from "./panelTheme";
import { relatedSentence, type RelatedRecord } from "./recordExtras";

const MAX_SHOWN = 4;

/** "Did you know?": places related to the open record, each opening its own details. Renders nothing without any. */
export default function RelatedPlaces({ related, onSelect, T }: { related: RelatedRecord[]; onSelect: (id: string) => void; T: PanelTheme }) {
  if (!related.length) return null;
  return (
    <section aria-labelledby="tm-related-title" style={{ marginTop: 20, paddingTop: 16, borderTop: "1px solid " + T.border }}>
      <h3 id="tm-related-title" style={{ margin: "0 0 8px", fontSize: "0.5625rem", fontWeight: 400, textTransform: "uppercase", letterSpacing: "0.1em", color: T.muted }}>
        Did you know?
      </h3>
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 10 }}>
        {related.slice(0, MAX_SHOWN).map(r => (
          <li key={r.id} style={{ fontSize: "0.75rem", lineHeight: 1.55, color: T.muted }}>
            <button
              type="button"
              onClick={() => onSelect(r.id)}
              style={{ display: "inline-block", minHeight: 24, padding: 0, border: "none", background: "none", font: "inherit", fontFamily: FONT_UI, fontWeight: 600, textAlign: "left", textDecoration: "underline", color: T.accent, cursor: "pointer" }}
            >
              {r.n}
            </button>{" "}
            <span style={{ color: T.body }}>({r.c})</span>
            <br />
            {relatedSentence(r)}
          </li>
        ))}
      </ul>
    </section>
  );
}
