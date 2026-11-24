import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { trapTab } from "./focusTrap";
import { FONT_UI, type PanelTheme } from "./panelTheme";

export interface TutorialTip {
  target: string; // id of the element the tip points at
  side: "center" | "top" | "right" | "left"; // where the card sits relative to it
  title: string;
  text: string;
}

const CARD_WIDTH = 310;
const GAP = 16;
const PAD = 6; // the spotlight sits this far inside the element's edges

interface Layout {
  spot: { left: number; top: number; width: number; height: number };
  card: { left: number; top: number };
}

/**
 * Tips shown one at a time, each with a spotlight on the part of the page it explains.
 * Tips whose element is not on the page are left out. Escape or Skip ends the tutorial.
 */
export default function Tutorial({ tips, onDone, T }: { tips: TutorialTip[]; onDone: () => void; T: PanelTheme }) {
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

  useLayoutEffect(place, [place]);
  useEffect(() => {
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [place]);
  useLayoutEffect(() => {
    const present = tips.filter(t => document.getElementById(t.target));
    if (present.length) setShown(present);
    else onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the tips are fixed for one run of the tutorial
  }, []);
  useEffect(() => {
    nextRef.current?.focus();
  }, [index, layout]);

  if (!tip || !shown) return null;
  const last = index === shown.length - 1;
  const button: React.CSSProperties = { minHeight: 32, padding: "6px 14px", borderRadius: 16, border: "1px solid " + T.border3, background: T.btnBg, color: T.body, fontFamily: FONT_UI, fontSize: "0.75rem", fontWeight: 600, cursor: "pointer" };

  return (
    <>
      <style>{`
        .tm-spot,.tm-coach{transition:left .5s ease,top .5s ease,width .5s ease,height .5s ease}
        @media (prefers-reduced-motion:reduce){.tm-spot,.tm-coach{transition:none}}
      `}</style>
      <div style={{ position: "fixed", inset: 0, zIndex: 59 }} />
      {layout && <div className="tm-spot" aria-hidden="true" style={{ position: "fixed", zIndex: 60, borderRadius: 14, boxShadow: "0 0 0 9999px rgba(20,21,24,0.55)", pointerEvents: "none", ...layout.spot }} />}
      <div
        ref={cardRef}
        className="tm-coach"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tm-tip-title"
        aria-describedby="tm-tip-text"
        onKeyDown={e => {
          if (e.key === "Escape") onDone();
          trapTab(e);
        }}
        style={{ position: "fixed", zIndex: 61, width: CARD_WIDTH, boxSizing: "border-box", padding: "16px 18px 14px", background: T.popover, border: "1px solid " + T.border3, borderRadius: 16, boxShadow: "0 12px 48px rgba(0,0,0,0.4)", visibility: layout ? "visible" : "hidden", ...(layout ? layout.card : { left: 0, top: 0 }) }}
      >
        <div style={{ fontFamily: FONT_UI, fontSize: "0.625rem", fontWeight: 600, letterSpacing: "0.14em", textTransform: "uppercase", color: T.muted }}>{`Tip ${index + 1} of ${shown.length}`}</div>
        <h2 id="tm-tip-title" style={{ margin: "6px 0", fontFamily: FONT_UI, fontSize: "1.0625rem", fontWeight: 700, lineHeight: 1.25, color: T.text }}>{tip.title}</h2>
        <p id="tm-tip-text" style={{ margin: "0 0 12px", fontSize: "0.8125rem", lineHeight: 1.55, color: T.body }}>{tip.text}</p>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          {!last && (
            <button type="button" onClick={onDone} style={button}>
              Skip
            </button>
          )}
          <button ref={nextRef} type="button" onClick={() => (last ? onDone() : setIndex(index + 1))} style={{ ...button, color: T.accent, borderColor: T.accent, background: T.accentBg }}>
            {last ? "Start" : "Next"}
          </button>
        </div>
      </div>
    </>
  );
}
