// Types for flatMap.js, which is plain JavaScript (the project carries no Three.js type package).
import type { Inset } from "./data";
import type { Rec } from "./records";

export interface MarkerLook {
  shape: string; // sphere, diamond, cube, cone or ring
  color: string; // marker color
  tint?: string; // pale variant, used to fill the badge of a stop already visited
}

export interface FlatMapData {
  countries: [string, number[][][]][];
  insets: Record<string, Inset>;
  records: Rec[];
  look: (record: Rec) => MarkerLook;
}

export interface FlatMap {
  setVisible(ids: Set<string>): void;
  setYear(year: number): void; // end of the span on the timeline
  setFrom(year: number): void; // start of the span; markers that began before it fade like those still to come
  setSelected(id: string | null): void;
  setJourney(records: Rec[]): void;
  setStop(index: number): void;
  setTheme(name: "light" | "dark"): void;
  /** `aimX`: viewport x where the marker should land; default the middle of the map element. */
  flyTo(record: Rec, close: boolean, done?: () => void, aimX?: number): void;
  flyHome(): void;
  follow(record: Rec | null, at?: (x: number, y: number) => void): void;
  dispose(): void;
}

export function createFlatMap(
  wrap: HTMLElement,
  data: FlatMapData,
  on: { pick: (record: Rec) => void; hover: (record: Rec | null) => void },
): FlatMap;
