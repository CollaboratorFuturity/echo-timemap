/*
 * Photos and related places of one record, loaded when its details panel opens.
 *
 * Both are optional extras: if a request fails, the panel shows the record
 * without them. Results are kept for the session, so reopening a record makes
 * no new request.
 */

import { useEffect, useState } from "react";
import { apiGet } from "@/api/client";

export interface RecordImage {
  url: string; // 960 px wide, served by this site
  thumb: string; // 330 px wide
  width: number;
  height: number;
  author: string | null;
  license: string;
  page: string; // the photo's page on Wikimedia Commons
}

export interface RelatedRecord {
  id: string;
  n: string;
  c: string;
  km: number;
  gap?: number; // related start year minus this record's; absent when either is undated
  layer?: string; // the heritage layer, when both share it
}

export interface RecordExtras {
  images: RecordImage[];
  related: RelatedRecord[];
}

const NONE: RecordExtras = { images: [], related: [] };
const NEAR_KM = 150; // same limits the backend uses to relate two records
const CLOSE_YEARS = 50;

const cache = new Map<string, RecordExtras>();

async function fetchExtras(id: string): Promise<RecordExtras> {
  const path = `/records/${encodeURIComponent(id)}`;
  const [images, related] = await Promise.all([
    apiGet<RecordImage[]>(`${path}/images`).catch(() => []),
    apiGet<RelatedRecord[]>(`${path}/related`).catch(() => []),
  ]);
  return { images, related };
}

/** The extras of the record with this id; empty while loading and when there are none. */
export function useRecordExtras(id: string | null): RecordExtras {
  const [loaded, setLoaded] = useState<{ id: string; extras: RecordExtras } | null>(null);

  useEffect(() => {
    if (!id || cache.has(id)) return;
    let current = true;
    fetchExtras(id).then(extras => {
      cache.set(id, extras);
      if (current) setLoaded({ id, extras });
    });
    return () => {
      current = false;
    };
  }, [id]);

  if (!id) return NONE;
  return cache.get(id) ?? (loaded?.id === id ? loaded.extras : NONE);
}

/** Why a place is related, as a sentence built from the stored facts. */
export function relatedSentence(r: RelatedRecord): string {
  const parts: string[] = [];
  if (r.layer) parts.push(`also about ${r.layer}`);
  // The distance is always stated: many links join distant places of the same theme and era.
  const km = Math.max(1, Math.round(r.km));
  parts.push(r.km <= NEAR_KM ? `only ${km} km away` : `${km.toLocaleString("en")} km away`);
  if (r.gap != null && Math.abs(r.gap) <= CLOSE_YEARS) {
    const years = Math.abs(r.gap);
    // Start years are often rounded to a century, so equal years are stated as "around the same time".
    parts.push(years === 0 ? "begun around the same time" : `begun ${years} year${years === 1 ? "" : "s"} ${r.gap > 0 ? "later" : "earlier"}`);
  }
  const text = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
  return text[0].toUpperCase() + text.slice(1) + ".";
}
