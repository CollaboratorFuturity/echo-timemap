/*
 * Photos and related places of one record, loaded when its details panel opens.
 *
 * Both are optional extras: if a request fails, the panel shows the record
 * without them. Results are kept for the session, so reopening a record makes
 * no new request.
 */

import { useEffect, useState } from "react";
import { apiGet } from "@/api/client";
import type { LinkFacts } from "./records";

export interface RecordImage {
  url: string; // 960 px wide, served by this site
  thumb: string; // 330 px wide
  width: number;
  height: number;
  author: string | null;
  license: string;
  page: string; // the photo's page on Wikimedia Commons
}

export interface RecordExtras {
  images: RecordImage[];
  related: LinkFacts[];
}

const NONE: RecordExtras = { images: [], related: [] };
const cache = new Map<string, RecordExtras>();

async function fetchExtras(id: string): Promise<RecordExtras> {
  const path = `/records/${encodeURIComponent(id)}`;
  const [images, related] = await Promise.all([
    apiGet<RecordImage[]>(`${path}/images`).catch(() => []),
    apiGet<LinkFacts[]>(`${path}/related`).catch(() => []),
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
