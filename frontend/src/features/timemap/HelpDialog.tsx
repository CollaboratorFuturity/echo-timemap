import { useEffect, useRef } from "react";
import { trapTab } from "./focusTrap";

/** "How to read this map". Wherever the controls are described (here, the map's label and hint) they must say the same thing. */
export default function HelpDialog({ onClose, onHowTo }: { onClose: () => void; onHowTo: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div
      className="help"
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-labelledby="tm-help-title"
      tabIndex={-1}
      onKeyDown={e => {
        if (e.key === "Escape") onClose();
        trapTab(e);
      }}
    >
      <button className="x" type="button" onClick={onClose} aria-label="Close help"><span aria-hidden="true">×</span></button>
      <h2 id="tm-help-title">How to read this map</h2>
      <p>Five dimensions, one page:</p>
      <p><b>1–2. Where.</b> Each dot sits at the place's real longitude and latitude. Overseas territories are on the dashed tiles west of the mainland.</p>
      <p><b>3. When it began.</b> The start year of every place, shown in its details and as a bar on the timeline.</p>
      <p><b>4. Time itself.</b> Move the timeline, or press play: a dot is small and faded until its start year arrives, then it grows and stays, since heritage persists. A data source without any dates, such as the ECHO Consortium, is always shown at full size. Press an era once to see everything up to its end, and again to see only that era; hold Shift, Command or Control while pressing another era to add it, or a chosen era to take it out; the bar at the left of the timeline moves the start.</p>
      <p><b>5. What kind.</b> Color is the heritage layer (religion, technology, urban…). Shape is the data source. A ring is a site whose period is not standardized yet.</p>
      <p>Click any pin, drag to move the map, scroll to zoom. Keyboard, with the map focused: arrows move, plus and minus zoom. The sites table, reached with Tab, lists every place shown.</p>
      <button className="btn go" type="button" onClick={onHowTo}>How to use this map</button>
    </div>
  );
}
