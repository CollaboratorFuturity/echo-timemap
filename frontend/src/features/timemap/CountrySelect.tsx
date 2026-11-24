import { useEffect, useId, useRef, useState } from "react";
import { FONT_UI, type PanelTheme } from "./panelTheme";

export interface CountryOption {
  value: string;
  label: string;
  count: number; // records in that country, in the sources that are switched on
}

/**
 * The country filter: a button that opens a list of countries with their record counts.
 * Keyboard: Enter, Space or Arrow Down opens; arrows, Home and End move; Enter chooses; Escape closes.
 */
export default function CountrySelect({ value, options, onChange, T }: {
  value: string;
  options: CountryOption[];
  onChange: (value: string) => void;
  T: PanelTheme;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();
  const selected = Math.max(0, options.findIndex(o => o.value === value));

  const show = () => {
    setActive(selected);
    setOpen(true);
  };
  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) buttonRef.current?.focus();
  };
  const choose = (index: number) => {
    onChange(options[index].value);
    close(true);
  };

  // Focus the list when it opens, and close on a press outside.
  useEffect(() => {
    if (!open) return;
    listRef.current?.focus();
    const outside = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  // Keep the active option in view while moving with the keyboard.
  useEffect(() => {
    if (open) listRef.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const onListKey = (e: React.KeyboardEvent) => {
    const last = options.length - 1;
    if (e.key === "ArrowDown") setActive(a => Math.min(last, a + 1));
    else if (e.key === "ArrowUp") setActive(a => Math.max(0, a - 1));
    else if (e.key === "Home") setActive(0);
    else if (e.key === "End") setActive(last);
    else if (e.key === "Enter" || e.key === " ") choose(active);
    else if (e.key === "Escape") close(true);
    else if (e.key === "Tab") { setOpen(false); return; }
    else if (e.key.length === 1) {
      const next = options.findIndex(o => o.label.toLowerCase().startsWith(e.key.toLowerCase()));
      if (next >= 0) setActive(next);
    } else return;
    e.preventDefault();
  };

  return (
    <div ref={rootRef} style={{ position: "relative" }}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`Country: ${options[selected]?.label}`}
        onClick={() => (open ? close(false) : show())}
        onKeyDown={e => {
          if (e.key === "ArrowDown") { e.preventDefault(); show(); }
        }}
        style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, width: "100%", minHeight: 34, padding: "7px 10px", background: T.inputBg, border: "1px solid " + (open ? T.accent : T.inputBorder), borderRadius: 8, color: T.text, fontFamily: FONT_UI, fontSize: "0.75rem", fontWeight: 500, textAlign: "left", cursor: "pointer" }}
      >
        <span>{options[selected]?.label}</span>
        <span aria-hidden="true" style={{ color: T.accent, transform: open ? "rotate(180deg)" : "none" }}>{"▾"}</span>
      </button>
      {open && (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          tabIndex={-1}
          aria-label="Country"
          aria-activedescendant={`${listId}-${active}`}
          onKeyDown={onListKey}
          style={{ position: "absolute", zIndex: 35, left: 0, right: 0, top: "calc(100% + 4px)", maxHeight: 260, overflowY: "auto", margin: 0, padding: 4, listStyle: "none", background: T.popover, border: "1px solid " + T.border3, borderRadius: 10, boxShadow: "0 10px 30px rgba(0,0,0,0.25)", outline: "none" }}
        >
          {options.map((o, i) => (
            <li
              key={o.value}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === selected}
              onClick={() => choose(i)}
              onPointerMove={() => setActive(i)}
              style={{ display: "flex", justifyContent: "space-between", gap: 8, minHeight: 28, alignItems: "center", padding: "4px 8px", borderRadius: 6, fontFamily: FONT_UI, fontSize: "0.75rem", fontWeight: i === selected ? 700 : 500, color: i === selected ? T.accent : T.body, background: i === active ? T.accentBg : "transparent", cursor: "pointer" }}
            >
              <span>{o.label}</span>
              <span style={{ fontSize: "0.6875rem", color: T.muted, fontWeight: 500 }}>{o.count}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
