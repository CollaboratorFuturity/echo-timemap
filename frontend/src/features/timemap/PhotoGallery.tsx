import { useState } from "react";
import type { RecordImage } from "./recordExtras";

// The map's theme tokens (THEMES in TimeMap.jsx); only these are used here.
export interface PanelTheme {
  barBg: string;
  border: string;
  muted: string;
  body: string;
  accent: string;
}

const PANEL_PHOTO_WIDTH = 312; // the details panel's width in CSS pixels

const arrow: React.CSSProperties = {
  minWidth: 30,
  minHeight: 30,
  border: "none",
  borderRadius: 15,
  background: "rgba(0,0,0,0.62)",
  color: "#fff",
  fontSize: "1rem",
  lineHeight: 1,
  cursor: "pointer",
};

/** Photos of one record, one at a time, each with its author and license. Renders nothing without photos. */
export default function PhotoGallery({ images, name, T }: { images: RecordImage[]; name: string; T: PanelTheme }) {
  const [index, setIndex] = useState(0);
  if (!images.length) return null;

  const count = images.length;
  const at = Math.min(index, count - 1);
  const photo = images[at];
  const step = (by: number) => setIndex((at + by + count) % count);

  return (
    <figure style={{ margin: 0, borderBottom: "1px solid " + T.border }}>
      <style>{`
        .tm-photo{animation:tm-photo-in .45s ease}
        @keyframes tm-photo-in{from{opacity:0}to{opacity:1}}
        @media (prefers-reduced-motion:reduce){.tm-photo{animation:none}}
      `}</style>
      <div style={{ position: "relative", aspectRatio: "3 / 2", background: T.barBg, overflow: "hidden" }}>
        <img
          key={photo.url}
          className="tm-photo"
          src={photo.url}
          srcSet={`${photo.thumb} 330w, ${photo.url} 960w`}
          sizes={`${PANEL_PHOTO_WIDTH}px`}
          alt={count > 1 ? `${name}, photo ${at + 1} of ${count}` : name}
          style={{ display: "block", width: "100%", height: "100%", objectFit: "cover" }}
        />
        {count > 1 && (
          <div style={{ position: "absolute", left: 8, right: 8, bottom: 8, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <button type="button" onClick={() => step(-1)} aria-label="Previous photo" style={arrow}>
              <span aria-hidden="true">{"‹"}</span>
            </button>
            <span aria-live="polite" style={{ padding: "3px 9px", borderRadius: 10, background: "rgba(0,0,0,0.62)", color: "#fff", fontSize: "0.6875rem" }}>
              <span aria-hidden="true">{at + 1} / {count}</span>
              <span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>{`Photo ${at + 1} of ${count}`}</span>
            </span>
            <button type="button" onClick={() => step(1)} aria-label="Next photo" style={arrow}>
              <span aria-hidden="true">{"›"}</span>
            </button>
          </div>
        )}
      </div>
      <figcaption style={{ padding: "6px 20px 7px", fontSize: "0.65625rem", lineHeight: 1.45, color: T.muted }}>
        Photo: {photo.author || "author not stated"}, {photo.license},{" "}
        <a href={photo.page} target="_blank" rel="noopener noreferrer" style={{ color: T.accent }}>
          Wikimedia Commons
        </a>
      </figcaption>
    </figure>
  );
}
