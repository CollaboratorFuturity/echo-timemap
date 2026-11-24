import { SOURCES } from "./data";
import { fy, isNatural, type Rec } from "./records";

/**
 * The text alternative to the map: every record the filters show, in two tables.
 * It is visually hidden until something inside it has keyboard focus.
 */
export default function SitesTable({ sites, points, onOpen }: { sites: Rec[]; points: Rec[]; onOpen: (record: Rec) => void }) {
  return (
    <div className="sites sr">
      <table>
        <caption>{`Sites currently shown (${sites.length}). This table is the text alternative to the map. Activate a site name to open its details panel.`}</caption>
        <thead>
          <tr><th scope="col">Site</th><th scope="col">Country</th><th scope="col">Heritage layer</th><th scope="col">Period</th><th scope="col">Begins</th></tr>
        </thead>
        <tbody>
          {sites.map(s => (
            <tr key={s.id}>
              <th scope="row"><button type="button" onClick={() => onOpen(s)}>{s.n}</button></th>
              <td>{s.c}</td>
              <td>{s.ht}</td>
              <td>{s.ap || "undated"}</td>
              <td>{isNatural(s) ? "natural (no start)" : s.sy != null ? fy(s.sy) : "undated"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {points.length > 0 && (
        <table>
          <caption>{`Institutions and other point records currently shown (${points.length}).`}</caption>
          <thead>
            <tr><th scope="col">Name</th><th scope="col">Type</th><th scope="col">Founded</th><th scope="col">City</th><th scope="col">Country</th><th scope="col">Source</th></tr>
          </thead>
          <tbody>
            {points.map(p => (
              <tr key={p.id}>
                <th scope="row"><button type="button" onClick={() => onOpen(p)}>{p.n}</button></th>
                <td>{p.ot ?? ""}</td>
                <td>{p.sy != null ? fy(p.sy) : "no data"}</td>
                <td>{p.ci ?? ""}</td>
                <td>{p.c}</td>
                <td>{SOURCES[p.src].label}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
