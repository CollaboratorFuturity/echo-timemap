import { useEffect, useRef, useState, type ReactNode } from "react";
import { EU_MAP, INSETS, SOURCES } from "./data";
import { createFlatMap, type FlatMap } from "./flatMap";
import type { RecordImage } from "./recordExtras";
import { fy, layerTint, markerLook, type Rec } from "./records";

export interface StopLabel {
  record: Rec;
  number: number;
  image?: RecordImage;
}

/**
 * The map area: it owns the flat map (flatMap.js) and keeps it in step with the page's state.
 * On top of the map it draws the label of the journey stop the visitor has arrived at,
 * a label for the marker under the pointer, and whatever the page passes as children.
 */
export default function MapStage({ records, visible, year, selected, focus, stops, stopIndex, arrived, theme, label, onPick, children }: {
  records: Rec[]; // every record the page holds; filters only hide markers
  visible: Set<string>;
  year: number;
  selected: string | null;
  focus: Rec | null; // the record the view should move to; null = the whole map
  stops: Rec[]; // the journey's stops, or an empty list
  stopIndex: number;
  arrived: StopLabel | null; // the stop to label once the view has reached it
  theme: "light" | "dark";
  label: string;
  onPick: (record: Rec) => void;
  children?: ReactNode;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const calloutRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<FlatMap | null>(null);
  const pickRef = useRef(onPick);
  const [hovered, setHovered] = useState<Rec | null>(null);
  const [callout, setCallout] = useState<StopLabel | null>(null);
  pickRef.current = onPick;

  // The map is built once; the records come from module data that is loaded before this component mounts.
  useEffect(() => {
    const map = createFlatMap(
      wrapRef.current!,
      { countries: EU_MAP, insets: INSETS, records, look: r => markerLook(r, SOURCES[r.src]) },
      { pick: r => pickRef.current(r), hover: setHovered },
    );
    mapRef.current = map;
    return () => {
      mapRef.current = null;
      map.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => mapRef.current?.setVisible(visible), [visible]);
  useEffect(() => mapRef.current?.setYear(year), [year]);
  useEffect(() => mapRef.current?.setSelected(selected), [selected]);
  useEffect(() => mapRef.current?.setTheme(theme), [theme]);
  useEffect(() => mapRef.current?.setJourney(stops), [stops]);
  useEffect(() => mapRef.current?.setStop(stopIndex), [stops, stopIndex]);

  // Move the view; a stop's label appears when the view has arrived.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    setCallout(null);
    map.follow(null);
    if (!focus) { map.flyHome(); return; }
    let current = true;
    map.flyTo(focus, Boolean(arrived), () => {
      if (!current || !arrived) return;
      setCallout(arrived);
      map.follow(arrived.record, (x, y) => {
        const el = calloutRef.current;
        if (el) { el.style.left = x + "px"; el.style.top = y + "px"; }
      });
    });
    return () => {
      current = false;
    };
    // `arrived` is derived from `focus` and the journey; the record's id is what matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.id, arrived?.number, stops]);

  const hoverSource = hovered ? SOURCES[hovered.src] : null;
  return (
    <div className="stage" id="tm-map" ref={wrapRef} tabIndex={0} role="application" aria-roledescription="Interactive map" aria-label={label}>
      {callout && (
        <div className="callout" ref={calloutRef} aria-hidden="true">
          {callout.image ? <img src={callout.image.thumb} alt="" /> : <span className="noimg" style={{ background: layerTint(callout.record.ht) }} />}
          <span>
            <small>{`Stop ${callout.number}${callout.record.sy != null ? ` · ${fy(callout.record.sy)}` : ""}`}</small>
            <b>{callout.record.n}</b>
          </span>
        </div>
      )}
      {hovered && hovered.id !== selected && hovered.id !== callout?.record.id && (
        <div className="hover" aria-hidden="true">
          <b>{hovered.n}</b>
          {hoverSource?.kind === "point"
            ? `${hovered.ot ?? hoverSource.label} · ${hovered.ci ? hovered.ci + ", " : ""}${hovered.c}`
            : `${hovered.c} · ${hovered.ap || "undated"} · ${hovered.ht ?? ""}`}
        </div>
      )}
      <div className="hint" aria-hidden="true">Click any pin · drag to move · scroll to zoom</div>
      {children}
    </div>
  );
}
