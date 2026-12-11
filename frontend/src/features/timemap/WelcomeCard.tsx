import { useEffect, useRef } from "react";
import { trapTab } from "./focusTrap";

/**
 * The greeting on a visitor's first view, shown once they have seen the map for a moment: what the page is,
 * and a choice between a guided journey and exploring freely. The page behind it is dimmed.
 */
export default function WelcomeCard({ onJourney, onExplore, onClose }: { onJourney: () => void; onExplore: () => void; onClose: () => void }) {
  const journeyRef = useRef<HTMLButtonElement>(null);
  useEffect(() => journeyRef.current?.focus(), []); // announces the card
  return (
    <div className="welcomeveil">
      <div
        className="welcome"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tm-welcome-title"
        aria-describedby="tm-welcome-text"
        onKeyDown={e => {
          if (e.key === "Escape") onClose();
          trapTab(e);
        }}
      >
        <h2 id="tm-welcome-title">Welcome to the 5D TimeMap</h2>
        <p id="tm-welcome-text">An interactive map for exploring Europe’s cultural heritage through time.</p>
        <div className="acts">
          <button className="btn go" type="button" ref={journeyRef} onClick={onJourney}>Take a guided journey</button>
          <button className="btn" type="button" onClick={onExplore}>I’ll explore myself</button>
        </div>
        <p className="later">You can start a guided journey any time with the “Ask for a journey” button.</p>
      </div>
    </div>
  );
}
