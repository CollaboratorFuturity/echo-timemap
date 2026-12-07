import { useEffect, useState } from "react";
import type { RecordImage } from "./recordExtras";

const ADVANCE_MS = 4600;
const reducedMotion = () => typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The photos of a record: they crossfade with a slow zoom and move on by themselves,
 * with previous, next and pause. Author and license are shown with every photo.
 * Without photos it shows a band in the record's color.
 */
export default function Gallery({ images, name, fallback }: { images: RecordImage[]; name: string; fallback: { color: string; label: string } }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(reducedMotion);
  const count = images.length;

  useEffect(() => {
    if (paused || count < 2) return;
    const timer = window.setInterval(() => setIndex(i => (i + 1) % count), ADVANCE_MS);
    return () => window.clearInterval(timer);
  }, [paused, count]);

  if (!count) {
    return (
      <div className="gallery">
        <div className="ph" style={{ background: fallback.color }}>{fallback.label}</div>
      </div>
    );
  }

  const at = Math.min(index, count - 1), photo = images[at];
  const step = (by: number) => setIndex((at + by + count) % count);
  return (
    <figure className="gallery" style={{ margin: 0 }}>
      {images.map((im, i) => (
        <img key={im.url} className={i === at ? "on" : ""} src={im.url} srcSet={`${im.thumb} 330w, ${im.url} 960w`} sizes="384px" alt={i === at ? (count > 1 ? `${name}, photo ${at + 1} of ${count}` : name) : ""} aria-hidden={i === at ? undefined : true} />
      ))}
      {count > 1 && (
        <>
          <button className="gnav l" type="button" onClick={() => step(-1)} aria-label="Previous photo"><span aria-hidden="true">‹</span></button>
          <button className="gnav r" type="button" onClick={() => step(1)} aria-label="Next photo"><span aria-hidden="true">›</span></button>
          <button className="gpause" type="button" onClick={() => setPaused(p => !p)} aria-pressed={paused} aria-label="Pause the photo slideshow">
            <span aria-hidden="true">{paused ? "▶" : "❚❚"}</span>
          </button>
        </>
      )}
      <figcaption className="credit">
        <a href={photo.page} target="_blank" rel="noopener noreferrer">{`Photo: ${photo.author || "author not stated"} · ${photo.license}`}</a>
        {count > 1 && <span className="pips" aria-hidden="true">{images.map((im, i) => <i key={im.url} className={i === at ? "on" : ""} />)}</span>}
      </figcaption>
    </figure>
  );
}
