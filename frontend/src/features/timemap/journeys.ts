/*
 * Guided journeys: what the visitor typed becomes up to 7 stops in order of
 * start year (POST /api/v1/journeys, see docs/API.md).
 */

import { apiGet, apiPost } from "@/api/client";
import type { RecordImage } from "./recordExtras";
import type { LinkFacts, Rec } from "./records";

export interface JourneyStop {
  record: Rec;
  via?: "match" | "related"; // "related": added because it is related to a matching stop, when fewer than 3 places match
  matched?: string[]; // words or phrases of the place that match the search; empty when found by meaning
  images: RecordImage[];
  next?: LinkFacts; // facts linking this stop to the following one; absent on the last stop
}

export interface JourneyResult {
  query: string;
  matches: number; // records that matched before the stops were chosen
  stops: JourneyStop[]; // empty when fewer than 3 records qualify
  themes: string[]; // preset themes to offer when there are no stops
}

/** The side-menu filters; a journey only visits records they allow. */
export interface JourneyFilters {
  sources: string[] | null; // null = every source
  layers: string[] | null;
  country: string | null;
}

/** A journey being followed. `index` is the stop the visitor is at; -1 is the introduction before the first stop. */
export interface ActiveJourney {
  query: string;
  matches: number;
  stops: JourneyStop[];
  index: number;
}

/** How many stops are about what was asked; the rest were added as related places. */
export const matchedStops = (stops: JourneyStop[]) => stops.filter(s => s.via !== "related").length;

export const fetchThemes = () => apiGet<string[]>("/journeys/themes");

export const createJourney = (q: string, filters: JourneyFilters) => apiPost<JourneyResult>("/journeys", { q, ...filters });
