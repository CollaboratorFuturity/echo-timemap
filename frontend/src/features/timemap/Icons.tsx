// Small inline icons; all decorative, so hidden from assistive technology.

export const Chevron = ({ className = "chev" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 6l5 5 5-5" />
  </svg>
);

/** Marks a link that opens another site in a new tab; it also says so to screen readers. */
export const External = () => (
  <>
    <svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 3H3v10h10v-3M9 3h4v4M13 3L7.5 8.5" />
    </svg>
    <span className="sr"> (opens in a new tab)</span>
  </>
);

export const Sun = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <circle cx="12" cy="12" r="4.2" />
    <path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3l1.7 1.7M17 17l1.7 1.7M5.3 18.7L7 17M17 7l1.7-1.7" />
  </svg>
);

export const Moon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
  </svg>
);

/** The "5D" mark of the TimeMap. */
export const Mark = () => (
  <svg className="mark" viewBox="0 0 66 40" aria-hidden="true">
    <circle className="c" cx="38" cy="20" r="12" fill="#DA80FF" />
    <rect className="tile" x="0" y="4" width="32" height="32" rx="7" />
    <text x="16" y="26" textAnchor="middle" fontSize="15.5" fontWeight="800" fontFamily="Montserrat,sans-serif" letterSpacing="-0.3">5D</text>
    <circle className="d" cx="59" cy="20" r="4" />
  </svg>
);
