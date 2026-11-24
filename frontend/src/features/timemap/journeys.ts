/*
 * Guided journeys: what the visitor typed becomes up to 7 stops in order of
 * start year (POST /api/v1/journeys, see docs/API.md).
 */

import { apiGet, apiPost } from "@/api/client";
import type { MapRecord } from "./data";
import type { RelatedRecord } from "./recordExtras";

export interface JourneyStop {
  record: MapRecord;
  next?: RelatedRecord; // facts linking this stop to the following one; absent on the last stop
}

export interface JourneyResult {
  query: string;
  matches: number;
  stops: JourneyStop[]; // empty when fewer than 3 records qualify
  themes: string[]; // preset themes to offer when there are no stops
}

/** The side-menu filters; a journey only visits records they allow. */
export interface JourneyFilters {
  sources: string[];
  layers: string[] | null;
  country: string | null;
}

/** A journey being followed: its stops and the one the visitor is at. */
export interface ActiveJourney {
  query: string;
  matches: number; // records that matched before the stops were chosen
  stops: JourneyStop[];
  index: number;
}

export const fetchThemes = () => apiGet<string[]>("/journeys/themes");

export const createJourney = (q: string, filters: JourneyFilters) => apiPost<JourneyResult>("/journeys", { q, ...filters });
