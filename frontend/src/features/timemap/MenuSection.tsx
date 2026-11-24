import { useId, useState, type ReactNode } from "react";
import { FONT_UI, type PanelTheme } from "./panelTheme";

/** A side-menu section that folds: its title is a button, its content hides when closed. */
export default function MenuSection({ title, children, T }: { title: string; children: ReactNode; T: PanelTheme }) {
  const [open, setOpen] = useState(true);
  const bodyId = useId();
  return (
    <section style={{ borderBottom: "1px solid " + T.border }}>
      <h2 style={{ margin: 0 }}>
        <button
          type="button"
          onClick={() => setOpen(o => !o)}
          aria-expanded={open}
          aria-controls={bodyId}
          style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", minHeight: 36, padding: "10px 14px", border: "none", background: "none", fontFamily: FONT_UI, fontSize: "0.625rem", fontWeight: 700, letterSpacing: "0.13em", textTransform: "uppercase", textAlign: "left", color: T.accent, cursor: "pointer" }}
        >
          <span>{title}</span>
          <span aria-hidden="true" style={{ fontSize: "0.75rem", transform: open ? "none" : "rotate(-90deg)" }}>{"▾"}</span>
        </button>
      </h2>
      {open && (
        <div id={bodyId} style={{ padding: "0 14px 14px" }}>
          {children}
        </div>
      )}
    </section>
  );
}
