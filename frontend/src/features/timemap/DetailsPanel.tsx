import { useEffect, useState } from "react";
import type { SourceDef } from "./data";
import Gallery from "./Gallery";
import { External } from "./Icons";
import { matchedStops, stopYear, type ActiveJourney } from "./journeys";
import { useRecordExtras } from "./recordExtras";
import { fy, layerTint, matchedText, nextStopSentence, relatedSentence, siteFacts, type Rec } from "./records";

const AUTO_ADVANCE_MS = 7000; // time on each stop while a journey plays
const MAX_NOTES = 2;

function pointFacts(r: Rec, source: SourceDef): string[] {
  const facts: string[] = [];
  if (r.sy != null) facts.push(`Founded in ${fy(r.sy)}.`);
  if (r.role) facts.push(`Role: ${r.role}.`);
  if (r.net) facts.push(`Also part of ${r.net}.`);
  facts.push(`Source: ${source.label}.`);
  return facts;
}

/**
 * The details panel. It shows one of four things:
 *   the introduction of a journey, before its first stop;
 *   a stop of the journey, with what leads to the next one and Previous / Play / Next / × (end the journey);
 *   a detour (another place opened during a journey), with the way back;
 *   a place opened on its own.
 */
export default function DetailsPanel({ record, source, journey, museums, known, onOpen, onGo, onEnd, onClose, onAsk }: {
  record: Rec | null;
  source: SourceDef | null;
  journey: ActiveJourney | null;
  museums: Rec[];
  known: (id: string) => boolean; // whether the map holds a record, so a note can link to it
  onOpen: (id: string) => void;
  onGo: (index: number) => void;
  onEnd: () => void;
  onClose: () => void;
  onAsk: () => void;
}) {
  const extras = useRecordExtras(record?.id ?? null);
  const [playing, setPlaying] = useState(false);

  const index = journey?.index ?? -1;
  const stop = journey && index >= 0 ? journey.stops[index] : null;
  const atStop = Boolean(record && stop && stop.record.id === record.id);
  const last = journey ? journey.stops.length - 1 : -1;

  // While playing, move on after a pause; stop at the end or when the visitor leaves the path.
  useEffect(() => {
    if (!playing) return;
    if (!atStop || index >= last) { setPlaying(false); return; }
    const timer = window.setTimeout(() => onGo(index + 1), AUTO_ADVANCE_MS);
    return () => window.clearTimeout(timer);
  }, [playing, atStop, index, last, onGo]);

  // ---- introduction of a journey ----
  if (journey && !record) {
    const first = journey.stops[0].record, final = journey.stops[last].record;
    const countries = new Set(journey.stops.map(s => s.record.c)).size;
    const matched = matchedStops(journey.stops), added = journey.stops.length - matched;
    const from = stopYear(journey.stops[0]), to = stopYear(journey.stops[last]);
    return (
      <aside className="panel" id="tm-details" tabIndex={-1} aria-label={`Journey: ${journey.query}`}>
        <div className="gallery"><div className="ph" style={{ background: "var(--hi)", color: "var(--ink)" }}>{journey.query}</div></div>
        <div className="text">
          <div className="kicker">{journey.story ? "Curated story" : "Your journey"}</div>
          <h2>{journey.query}</h2>
          {journey.story ? (
            // A curated story: its own introduction, then its extent.
            <>
              {journey.intro && <p className="story">{journey.intro}</p>}
              <p className="story">
                {`${journey.stops.length} stops across ${countries} ${countries === 1 ? "country" : "countries"}`}
                {from != null && to != null ? `, from ${fy(from)} to ${fy(to)}.` : "."}
              </p>
            </>
          ) : added > 0 ? (
            // Too few places are about what was asked: say so, and say what the other stops are.
            <p className="story">
              {`Only ${matched} ${matched === 1 ? "place matches" : "places match"} “${journey.query}”: ${journey.stops.slice(0, matched).map(s => s.record.n).join(" and ")}. `}
              {`The journey starts there and goes on to ${added} related ${added === 1 ? "place" : "places"}: same theme, nearby, or from the same time.`}
            </p>
          ) : (
            <p className="story">
              {`${journey.matches} places match. We picked ${journey.stops.length} stops across ${countries} ${countries === 1 ? "country" : "countries"}`}
              {first.sy != null && final.sy != null ? `, from ${fy(first.sy)} to ${fy(final.sy)}.` : "."}
            </p>
          )}
        </div>
        <div className="ctl">
          <span className="dots" />
          <button className="btn" type="button" onClick={onEnd}>End</button>
          <button className="btn go" type="button" onClick={() => onGo(0)}>Begin</button>
        </div>
      </aside>
    );
  }
  if (!record || !source) return null;

  const isPoint = source.kind === "point";
  const color = isPoint ? source.color ?? "#D5D7DC" : layerTint(record.ht);
  const place = [record.ci && record.ci !== "Various" ? record.ci : null, record.c].filter(Boolean).join(", ");
  const period = record.ap || (record.sy != null ? fy(record.sy) : isPoint ? "" : "undated");
  const facts = isPoint ? pointFacts(record, source) : siteFacts(record, museums);
  const stopIds = new Set(journey?.stops.map(s => s.record.id));
  // A note never points at a stop of the journey, or at the same site listed again under another country.
  const notes = extras.related.filter(f => known(f.id) && !stopIds.has(f.id) && f.n !== record.n).slice(0, MAX_NOTES);
  const kicker = atStop && journey ? `Stop ${index + 1} of ${journey.stops.length} · ${stop?.via === "related" ? "related place" : journey.query}` : journey ? "Detour from your journey" : isPoint ? source.label : "Selected site";

  return (
    <aside className="panel" id="tm-details" tabIndex={-1} aria-label={`Details: ${record.n}`}>
      <Gallery key={`photos-${record.id}`} images={extras.images} name={record.n} fallback={{ color, label: isPoint ? record.ot ?? "" : record.ht ?? "" }} />
      <div className="text" key={`text-${record.id}`} style={{ ["--c" as string]: color }}>
        <div className="kicker" aria-live="polite">{kicker}</div>
        <h2>{record.n}</h2>
        <div className="meta">
          {place && <span className="pill">{place}</span>}
          {period && <span className="pill">{period}{record.og ? " (ongoing)" : ""}</span>}
          <span className="pill"><i style={{ background: color }} />{isPoint ? record.ot ?? source.label : record.ht}</span>
          {!isPoint && record.uc && <span className="pill">{record.uc}</span>}
        </div>
        {/* A related stop matched nothing: the line above its name already says what it is. */}
        {atStop && stop?.note && <p className="storynote">{stop.note}</p>}
        {atStop && stop?.matched && stop.via === "match" && <p className="why"><b>Matched:</b> {matchedText(stop.matched)}</p>}
        {record.d && <p className="story">{record.d.replace(/\.?$/, ".")}</p>}
        {facts.length > 0 && <ul className="facts">{facts.map(f => <li key={f}>{f}</li>)}</ul>}
        {notes.map(f => {
          const text = relatedSentence(f);
          return (
            <section className="fun" key={f.id}>
              <h3>Did you know?</h3>
              {text.before}<b>{f.n}</b>{text.after}
              <button className="lnk" type="button" onClick={() => onOpen(f.id)}>Take a detour there →<span className="sr">{`: ${f.n}`}</span></button>
            </section>
          );
        })}
        {(record.up || record.ow || record.w) && (
          <div className="links">
            {record.up && <a href={record.up} target="_blank" rel="noopener noreferrer">UNESCO listing<External /></a>}
            {record.ow && <a href={record.ow} target="_blank" rel="noopener noreferrer">Official site<External /></a>}
            {record.w && <a href={record.w} target="_blank" rel="noopener noreferrer">Visit website<External /></a>}
          </div>
        )}
        {atStop && stop && (
          <div className="bridge">
            {stop.next ? (
              <><small>Next stop</small><b>{stop.next.n}</b>{nextStopSentence(stop.next, stop.via === "story")}</>
            ) : (
              <><small>Journey complete</small><b>Where to next?</b>Keep exploring the map freely, or ask for another journey.</>
            )}
          </div>
        )}
      </div>
      <div className="ctl">
        {atStop && journey ? (
          <>
            <button className="btn" type="button" onClick={() => onGo(index - 1)} disabled={index === 0}><span aria-hidden="true">← </span>Previous</button>
            <button className="btn" type="button" onClick={() => setPlaying(p => !p)} disabled={index >= last} aria-pressed={playing}>{playing ? "Pause" : "Play"}</button>
            {index < last
              ? <button className="btn go" type="button" onClick={() => onGo(index + 1)}>Next →</button>
              : <button className="btn go" type="button" onClick={onEnd}>Finish</button>}
            <button className="btn quit" type="button" onClick={onEnd} aria-label="End journey" title="End journey"><span aria-hidden="true">×</span></button>
          </>
        ) : journey ? (
          <>
            <span className="dots" />
            <button className="btn" type="button" onClick={onEnd}>End journey</button>
            <button className="btn go" type="button" onClick={() => onGo(Math.max(0, index))}>Back to the journey</button>
          </>
        ) : (
          <>
            <span className="dots" />
            <button className="btn" type="button" onClick={onClose}>Close</button>
            <button className="btn go" type="button" onClick={onAsk}>Ask for a journey</button>
          </>
        )}
      </div>
    </aside>
  );
}
