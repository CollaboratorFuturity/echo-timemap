import { describe, expect, it } from "vitest";
import type { SourceDef } from "./data";
import { fy, isNatural, km, LAYERS, layerTint, markerLook, matchedText, nextStopSentence, pct, relatedSentence, siteFacts, years, type Rec } from "./records";

const site = (over: Partial<Rec> = {}): Rec => ({ id: "unesco-1", src: "unesco", n: "Pont du Gard", c: "France", la: 43.95, lo: 4.54, ...over });
const SITES: SourceDef = { label: "UNESCO World Heritage", kind: "site", shape: "sphere", color: null, defaultOn: true, note: null };
const MUSEUMS: SourceDef = { label: "NE-MO museums", kind: "point", shape: "diamond", color: "#E0A93B", defaultOn: false, note: null };

describe("years as text", () => {
  it("writes BCE and CE, and has no year zero", () => {
    expect(fy(-500)).toBe("500 BCE");
    expect(fy(1248)).toBe("1248 CE");
    expect(fy(0)).toBe("1 CE");
  });

  it("places a year on the timeline between 0 and 100", () => {
    expect(pct(-3000)).toBe(0);
    expect(pct(2025)).toBe(100);
    expect(pct(-9000)).toBe(0); // older than the timeline: clamped
    expect(pct(0)).toBeCloseTo(59.7, 1);
  });

  it("writes a span of years", () => {
    expect(years(1)).toBe("1 year");
    expect(years(30)).toBe("30 years");
    expect(years(2000)).toBe("2 thousand years");
    expect(years(2500)).toBe("2.5 thousand years");
  });
});

describe("markers", () => {
  it("colors a site by its heritage layer", () => {
    expect(markerLook(site({ ht: "religion" }), SITES)).toEqual({ shape: "sphere", color: LAYERS.religion.marker, tint: LAYERS.religion.tint });
  });

  it("falls back to the neutral layer for an unknown or missing one", () => {
    expect(markerLook(site({ ht: "astronomy" }), SITES).color).toBe(LAYERS.other.marker);
    expect(layerTint(undefined)).toBe(LAYERS.other.tint);
  });

  it("gives a point record its source's shape and color", () => {
    expect(markerLook(site({ src: "nemo" }), MUSEUMS)).toMatchObject({ shape: "diamond", color: "#E0A93B" });
  });

  it("knows a natural site by its layer or its flag", () => {
    expect(isNatural(site({ ht: "natural" }))).toBe(true);
    expect(isNatural(site({ natural_top: true }))).toBe(true);
    expect(isNatural(site({ ht: "urban" }))).toBe(false);
  });
});

describe("distance", () => {
  it("measures Paris to Berlin as about 878 km", () => {
    expect(km({ la: 48.8566, lo: 2.3522 }, { la: 52.52, lo: 13.405 })).toBeCloseTo(878, -1);
  });

  it("is zero between a place and itself", () => {
    expect(km({ la: 50, lo: 10 }, { la: 50, lo: 10 })).toBe(0);
  });
});

describe("facts about a site", () => {
  const thisYear = new Date().getFullYear();

  it("tells when its story starts and that it is still in use", () => {
    expect(siteFacts(site({ sy: 1028, og: true }), [])[0]).toBe(`Its story starts in 1028 CE, ${thisYear - 1028} years ago, and it is still in use or inhabited.`);
  });

  it("tells the UNESCO listing with its criteria", () => {
    expect(siteFacts(site({ yi: 1985, cr: "i, iii, iv" }), [])).toContain("On the UNESCO World Heritage list since 1985, under criteria i, iii, iv.");
  });

  it("names the nearest museum only when it is within 80 km", () => {
    const near = site({ id: "nemo-1", src: "nemo", n: "Musée de la Romanité", ci: "Nîmes", la: 43.834, lo: 4.36 });
    const far = site({ id: "nemo-2", src: "nemo", n: "Museum far away", la: 55, lo: 20 });
    expect(siteFacts(site(), [far, near])).toContain("Museum nearby: Musée de la Romanité in Nîmes, 19 km away.");
    expect(siteFacts(site(), [far]).some(f => f.startsWith("Museum nearby"))).toBe(false);
  });

  it("says a natural site has no start date", () => {
    expect(siteFacts(site({ ht: "natural" }), [])[0]).toBe("A natural site: a landscape or formation with no human start date.");
  });
});

describe("sentences about a link between two places", () => {
  it("says a nearby place is only so far away, and when it began", () => {
    const text = relatedSentence({ id: "x", n: "The Maison Carrée of Nîmes", c: "France", km: 19.2, gap: 2 });
    expect(text.before).toBe("Only 19 km from here is ");
    expect(text.after).toBe(" (France), begun 2 years later.");
  });

  it("always states the distance, and what both places share", () => {
    const text = relatedSentence({ id: "x", n: "Old Town of Segovia and its Aqueduct", c: "Spain", km: 1041.6, gap: 0, layer: "technology", criteria: "i, iii, iv" });
    expect(text.before).toBe("1,042 km from here is ");
    expect(text.after).toBe(" (Spain), begun around the same time. Both places share the technology theme and the same UNESCO criteria (i, iii, iv).");
  });

  it("leaves the timing out when either place is undated", () => {
    expect(relatedSentence({ id: "x", n: "Somewhere", km: 300 }).after).toBe(".");
  });

  it("explains why the next stop follows", () => {
    expect(nextStopSentence({ id: "x", n: "Notre-Dame Cathedral in Tournai", km: 593.2, gap: 72 })).toBe("It begins 72 years later, 593 km away.");
    expect(nextStopSentence({ id: "x", n: "Earlier place", km: 12, gap: -1, layer: "religion" })).toBe("Shares the religion theme. It begins 1 year earlier, 12 km away.");
    // In a curated story the years are the story's, not the places' start years.
    expect(nextStopSentence({ id: "x", n: "Old City of Berne", km: 640.4, gap: 57 }, true)).toBe("57 years later, 640 km away.");
    expect(nextStopSentence({ id: "x", n: "Same year", km: 3, gap: 0 }, true)).toBe("Around the same time, 3 km away.");
    expect(nextStopSentence({ id: "x", n: "Undated", km: 3 }, true)).toBe("3 km away.");
  });
});

describe("why a stop matched", () => {
  it("lists the matching words, or says the place was found by meaning", () => {
    expect(matchedText(["Prague", "astronomical clock"])).toBe("Prague, astronomical clock");
    expect(matchedText([])).toBe("similar in meaning to your search");
  });
});
