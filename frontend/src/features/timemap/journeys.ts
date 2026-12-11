/*
 * Guided journeys: what the visitor typed becomes up to 7 stops in order of
 * start year (POST /api/v1/journeys, see docs/API.md). A curated story
 * (GET /api/v1/stories/{id}) comes back in the same shape, with its stops in
 * its own order, each with a note and the year of what the note tells.
 */

import { apiGet, apiPost } from "@/api/client";
import type { RecordImage } from "./recordExtras";
import type { LinkFacts, Rec } from "./records";

export interface JourneyStop {
  record: Rec;
  via?: "match" | "related" | "story"; // "related": added because it is related to a matching stop, when fewer than 3 places match
  matched?: string[]; // words or phrases of the place that match the search; empty when found by meaning
  note?: string; // curated story: why the place is in the story
  year?: number; // curated story: the year of what the note tells, negative = BCE
  images: RecordImage[];
  next?: LinkFacts; // facts linking this stop to the following one; absent on the last stop
}

export interface JourneyResult {
  query: string; // what was asked; a curated story's title
  story?: string; // curated story: its id
  intro?: string; // curated story: its introduction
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
  story?: string;
  intro?: string;
  matches: number;
  stops: JourneyStop[];
  index: number;
}

/** How many stops are about what was asked; the rest were added as related places. */
export const matchedStops = (stops: JourneyStop[]) => stops.filter(s => s.via !== "related").length;

/** The year a stop stands for: a story's own year for it, else the place's start year. */
export const stopYear = (stop: JourneyStop) => stop.year ?? stop.record.sy;

/** A curated story as listed on the journey card. */
export interface StorySummary {
  id: string;
  title: string;
  intro: string;
  stops: number;
}

export const fetchThemes = () => apiGet<string[]>("/journeys/themes");

export const fetchStories = () => apiGet<StorySummary[]>("/stories");

export const fetchStory = (id: string) => apiGet<JourneyResult>(`/stories/${encodeURIComponent(id)}`);

export const createJourney = (q: string, filters: JourneyFilters) => apiPost<JourneyResult>("/journeys", { q, ...filters });
