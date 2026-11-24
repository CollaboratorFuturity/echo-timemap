import { describe, expect, it } from "vitest";
import * as data from "./data";
import type { Rec } from "./records";

const record = (id: string, src: string): Rec => ({ id, src, n: id, c: "France", la: 48, lo: 2 });

describe("setTimemapData", () => {
  it("splits the records into sites and points, and drops records of unknown sources", () => {
    data.setTimemapData({
      sources: [
        { id: "unesco", label: "UNESCO World Heritage", kind: "site", shape: "sphere", color: null, defaultOn: true, note: null },
        { id: "nemo", label: "NE-MO museums", kind: "point", shape: "diamond", color: "#E0A93B", defaultOn: false, note: null },
      ],
      records: [record("unesco-0", "unesco"), record("nemo-0", "nemo"), record("ghost-0", "ghost")],
      countries: [],
      insets: {},
    });
    expect(data.RECORDS.map(r => r.id)).toEqual(["unesco-0", "nemo-0"]);
    expect(data.SITE_RECORDS.map(r => r.id)).toEqual(["unesco-0"]);
    expect(data.POINT_RECORDS.map(r => r.id)).toEqual(["nemo-0"]);
  });

  it("gives a point source without a color one from the fallback palette, and leaves site sources alone", () => {
    data.setTimemapData({
      sources: [
        { id: "unesco", label: "Sites", kind: "site", shape: "sphere", color: null, defaultOn: true, note: null },
        { id: "new", label: "New source", kind: "point", shape: "cube", color: null, defaultOn: false, note: null },
      ],
      records: [],
      countries: [],
      insets: {},
    });
    expect(data.SOURCES.new.color).toMatch(/^#[0-9A-F]{6}$/i);
    expect(data.SOURCES.unesco.color).toBeNull();
  });
});
