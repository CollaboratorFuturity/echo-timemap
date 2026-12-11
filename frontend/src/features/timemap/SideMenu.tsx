import CountrySelect, { type CountryOption } from "./CountrySelect";
import type { SourceDef } from "./data";
import { stopYear, type ActiveJourney } from "./journeys";
import MenuSection from "./MenuSection";
import { fy, LAYERS } from "./records";

const LAYER_NAMES = Object.keys(LAYERS).filter(l => l !== "other");

/** The side menu: the journey's stops, then search and the filters, each in a folding section. */
export default function SideMenu({ open, journey, onDetour, onGoToStop, search, onSearch, country, countries, onCountry, sources, sourcesOn, sourceCounts, onToggleSource, layersOn, layerCounts, onToggleLayer, onAllLayers }: {
  open: boolean; // closed, the menu slides away; it stays in the page so it can slide back
  journey: ActiveJourney | null;
  onDetour: boolean; // the details panel shows a place that is not the current stop
  onGoToStop: (index: number) => void;
  search: string;
  onSearch: (text: string) => void;
  country: string;
  countries: CountryOption[];
  onCountry: (value: string) => void;
  sources: Record<string, SourceDef>;
  sourcesOn: Set<string>;
  sourceCounts: Record<string, number>;
  onToggleSource: (id: string) => void;
  layersOn: Set<string>;
  layerCounts: Record<string, number>;
  onToggleLayer: (layer: string) => void;
  onAllLayers: (on: boolean) => void;
}) {
  return (
    <nav className={`side${open ? "" : " shut"}`} id="tm-side" aria-label="Search and filters">
      {journey && (
        <MenuSection title="Your journey" className="journey">
          <div className="jname">{journey.query}</div>
          <ol>
            {journey.stops.map((s, i) => (
              <li key={s.record.id}>
                <button className="jstop" type="button" onClick={() => onGoToStop(i)} aria-current={i === journey.index && !onDetour ? "step" : undefined}>
                  <b aria-hidden="true">{i + 1}</b>
                  <span>
                    <span className="sr">{`Stop ${i + 1}: `}</span>
                    {s.record.n}
                    <small>{stopYear(s) != null ? `${fy(stopYear(s)!)} · ` : ""}{s.record.c}{s.via === "related" ? " · related place" : ""}</small>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </MenuSection>
      )}

      <MenuSection title="Search">
        <input className="inp" type="search" value={search} onChange={e => onSearch(e.target.value)} placeholder="Search sites, countries…" aria-label="Search sites and countries" />
      </MenuSection>

      <MenuSection title="Country">
        <CountrySelect value={country} options={countries} onChange={onCountry} />
      </MenuSection>

      <MenuSection title="Data sources">
        <div role="group" aria-label="Data sources">
          {Object.entries(sources).map(([id, def]) => {
            const color = def.kind === "point" ? def.color ?? "#A0A6B0" : "#C9D5E4";
            return (
              <button key={id} className="row" type="button" onClick={() => onToggleSource(id)} aria-pressed={sourcesOn.has(id)}>
                <i className={`glyph ${def.kind === "point" ? def.shape : ""}`} style={{ background: color, ["--g" as string]: color }} />
                <span>{def.label}</span>
                <em>{sourceCounts[id] ?? 0}</em>
              </button>
            );
          })}
        </div>
      </MenuSection>

      <MenuSection title="Heritage layer (5th D)">
        <div className="allnone">
          <button type="button" onClick={() => onAllLayers(true)} aria-label="Show all heritage layers">All</button>
          <button type="button" onClick={() => onAllLayers(false)} aria-label="Hide all heritage layers">None</button>
        </div>
        <div role="group" aria-label="Heritage layer">
          {LAYER_NAMES.map(layer => (
            <button key={layer} className="row" type="button" onClick={() => onToggleLayer(layer)} aria-pressed={layersOn.has(layer)}>
              <i className="glyph" style={{ background: LAYERS[layer].tint }} />
              <span>{layer}</span>
              <em>{layerCounts[layer] ?? 0}</em>
            </button>
          ))}
        </div>
      </MenuSection>
    </nav>
  );
}
