import { useId, useState, type ReactNode } from "react";
import { Chevron } from "./Icons";

/** A side-menu section that folds: its title is a button, its content hides when closed. */
export default function MenuSection({ title, className = "", children }: { title: string; className?: string; children: ReactNode }) {
  const [open, setOpen] = useState(true);
  const bodyId = useId();
  return (
    <section className={`sec ${className}${open ? "" : " shut"}`}>
      <h2>
        <button className="lab" type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-controls={bodyId}>
          <span>{title}</span>
          <Chevron />
        </button>
      </h2>
      {open && <div id={bodyId}>{children}</div>}
    </section>
  );
}
