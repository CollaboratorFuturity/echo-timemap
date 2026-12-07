import { useEffect, useId, useRef, useState } from "react";
import { Chevron } from "./Icons";

export interface CountryOption {
  value: string;
  label: string;
  count: number; // records in that country, in the sources that are switched on
}

/**
 * The country filter: a button that opens a list of countries with their record counts.
 * Keyboard: Enter, Space or an arrow opens; arrows, Home, End or a typed letter move; Enter chooses; Escape closes.
 */
export default function CountrySelect({ value, options, onChange }: { value: string; options: CountryOption[]; onChange: (value: string) => void }) {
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
      const next = options.findIndex((o, i) => i > 0 && o.label.toLowerCase().startsWith(e.key.toLowerCase()));
      if (next > 0) setActive(next);
    } else return;
    e.preventDefault();
  };

  return (
    <div className="ddwrap" ref={rootRef}>
      <button
        className="inp dd"
        ref={buttonRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`Country: ${options[selected]?.label}`}
        onClick={() => (open ? close(false) : show())}
        onKeyDown={e => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); show(); }
        }}
      >
        <span>{options[selected]?.label}</span>
        <Chevron className="" />
      </button>
      {open && (
        <ul className="ddpop" ref={listRef} id={listId} role="listbox" tabIndex={-1} aria-label="Country" aria-activedescendant={`${listId}-${active}`} onKeyDown={onListKey}>
          {options.map((o, i) => (
            <li key={o.value} id={`${listId}-${i}`} className={`ddi${i === active ? " act" : ""}`} role="option" aria-selected={i === selected} onClick={() => choose(i)} onPointerMove={() => setActive(i)}>
              <span>{o.label}</span>
              <em>{o.count}</em>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
