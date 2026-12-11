/*
 * What the page knows about a record: its fields, its colors, and the short
 * sentences built from its facts. No rendering here.
 */

import type { MarkerLook } from "./flatMap";
import type { SourceDef } from "./data";

/** A map record with the short keys the API uses (docs/API.md). */
export interface Rec {
  id: string;
  src: string;
  n: string; // name
  c: string; // country
  ci?: string; // city
  la: number;
  lo: number;
  sy?: number | null; // start year, negative = BCE
  ey?: number | null;
  ap?: string; // period as text
  ht?: string; // heritage layer
  d?: string; // description
  og?: boolean; // still in use
  ov?: boolean; // overseas, shown on an inset tile
  natural_top?: boolean;
  uc?: string; // UNESCO category
  cr?: string; // UNESCO criteria
  yi?: number; // year inscribed
  up?: string; // UNESCO page
  ow?: string; // official site
  ot?: string; // organization type
  w?: string; // website
  net?: string; // network
  role?: string;
  assoc?: boolean;
}

export const YEAR_MIN = -3000, YEAR_MAX = 2025;
const THIS_YEAR = new Date().getFullYear();

/** A year as text. The calendar has no year zero. */
export const fy = (y: number) => (y < 0 ? `${Math.abs(y)} BCE` : `${Math.max(1, y)} CE`);
/** Position of a year on the timeline, 0 to 100. */
export const pct = (y: number) => Math.max(0, Math.min(100, ((y - YEAR_MIN) / (YEAR_MAX - YEAR_MIN)) * 100));

export const isNatural = (r: Rec) => Boolean(r.natural_top) || r.ht === "natural";

// Heritage layers, Immersive ECHO palette (docs/STYLEGUIDE.md): the pale tint for the interface, and the
// marker color (the tint with saturation +0.3 and lightness -0.17; military and other stay neutral gray).
export const LAYERS: Record<string, { tint: string; marker: string }> = {
  architecture: { tint: "#F4C3AE", marker: "#FF824C" },
  art: { tint: "#EBB5E4", marker: "#F456DF" },
  commerce: { tint: "#F4E3A8", marker: "#FFD646" },
  "food/agriculture": { tint: "#E0CBAA", marker: "#E7AB4C" },
  language: { tint: "#AFC8F2", marker: "#4B8EFF" },
  military: { tint: "#CCD2DB", marker: "#94A0AE" },
  music: { tint: "#B56A92", marker: "#A42468" },
  "politics/government": { tint: "#F2A9A6", marker: "#FF4A42" },
  religion: { tint: "#C6BEF0", marker: "#775FF9" },
  technology: { tint: "#D6E5A0", marker: "#CAF23D" },
  urban: { tint: "#A3E0E4", marker: "#41E4EF" },
  natural: { tint: "#B4E3B0", marker: "#5FE953" },
  other: { tint: "#D5D7DC", marker: "#A0A6B0" },
};
const NO_LAYER = LAYERS.other;

export const layerTint = (layer?: string) => (LAYERS[layer ?? ""] ?? NO_LAYER).tint;

/** How a record's marker looks: sites by heritage layer, point records by their source. */
export function markerLook(r: Rec, source: SourceDef): MarkerLook {
  if (source.kind === "point") return { shape: source.shape, color: source.color ?? NO_LAYER.marker, tint: "#EAD7F7" };
  const layer = LAYERS[r.ht ?? ""] ?? NO_LAYER;
  return { shape: "sphere", color: layer.marker, tint: layer.tint };
}

/** Distance between two places in kilometers. */
export function km(a: { la: number; lo: number }, b: { la: number; lo: number }): number {
  const p = Math.PI / 180, dla = (b.la - a.la) * p, dlo = (b.lo - a.lo) * p;
  const h = Math.sin(dla / 2) ** 2 + Math.cos(a.la * p) * Math.cos(b.la * p) * Math.sin(dlo / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

const NEARBY_MUSEUM_KM = 80;

/** A span of years as text: "30 years", "1 year", "2.5 thousand years". */
export const years = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace(".0", "")} thousand years` : `${n} ${n === 1 ? "year" : "years"}`);

/** A few facts about a site, as sentences built from its own fields and the museums on the map. */
export function siteFacts(r: Rec, museums: Rec[]): string[] {
  const facts: string[] = [];
  if (r.sy != null) facts.push(`Its story starts in ${fy(r.sy)}, ${years(THIS_YEAR - r.sy)} ago${r.og ? ", and it is still in use or inhabited" : ""}.`);
  else if (isNatural(r)) facts.push("A natural site: a landscape or formation with no human start date.");
  if (r.yi) facts.push(`On the UNESCO World Heritage list since ${r.yi}${r.cr ? `, under criteria ${r.cr}` : ""}.`);
  if (r.ov) facts.push("An overseas territory, shown on an inset tile west of the mainland.");
  let nearest: Rec | null = null, best = Infinity;
  for (const m of museums) { const d = km(r, m); if (d < best) { best = d; nearest = m; } }
  if (nearest && best <= NEARBY_MUSEUM_KM) facts.push(`Museum nearby: ${nearest.n}${nearest.ci ? ` in ${nearest.ci}` : ""}, ${Math.max(1, Math.round(best))} km away.`);
  return facts;
}

/** The facts the API stores about a link between two records (GET /records/{id}/related, and a stop's `next`). */
export interface LinkFacts {
  id: string;
  n: string;
  c?: string;
  km: number;
  gap?: number | null; // other start year minus this one's
  layer?: string;
  criteria?: string;
}

const NEAR_KM = 150;

const when = (gap: number | null | undefined, lead: string) =>
  gap == null ? "" : gap === 0 ? `${lead} around the same time` : `${lead} ${years(Math.abs(gap))} ${gap > 0 ? "later" : "earlier"}`;

const shared = (f: LinkFacts) => [f.layer && `the ${f.layer} theme`, f.criteria && `the same UNESCO criteria (${f.criteria})`].filter(Boolean).join(" and ");

/** "Did you know?": the text before and after the related place's name. */
export function relatedSentence(f: LinkFacts): { before: string; after: string } {
  const distance = Math.max(1, Math.round(f.km)).toLocaleString("en");
  const both = shared(f);
  return {
    before: `${f.km <= NEAR_KM ? "Only " : ""}${distance} km from here is `,
    after: `${f.c ? ` (${f.c})` : ""}${when(f.gap, ", begun")}.${both ? ` Both places share ${both}.` : ""}`,
  };
}

/** Why a journey stop was picked: the words it matched by, or none of them when it was found by meaning. */
export const matchedText = (phrases: string[]) => (phrases.length ? phrases.join(", ") : "similar in meaning to your search");

/** Why the next stop follows this one. In a curated story the gap is between the years the stops stand for,
 *  not the places' start years, so it is not said to "begin" then. */
export function nextStopSentence(f: LinkFacts, story = false): string {
  const both = shared(f);
  const plain = when(f.gap, "").trim();
  const timing = story ? plain.charAt(0).toUpperCase() + plain.slice(1) : when(f.gap, "It begins");
  return `${both ? `Shares ${both}. ` : ""}${timing ? `${timing}, ` : ""}${Math.max(1, Math.round(f.km)).toLocaleString("en")} km away.`;
}
