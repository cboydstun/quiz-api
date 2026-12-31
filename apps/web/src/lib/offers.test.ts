import { describe, expect, it } from "vitest";
import { TEST_OFFERS } from "@/test-utils/offers";
import { ES } from "./i18n/es";
import { hasLiveOffers, OFFERS, offersFor } from "./offers";

const ids = (offers: { id: string }[]) => offers.map((offer) => offer.id);

describe("offersFor", () => {
  it("never returns an offer without a link", () => {
    const pending = TEST_OFFERS.map((offer) => ({ ...offer, url: null }));
    expect(offersFor("gear", {}, pending)).toEqual([]);
    expect(hasLiveOffers(pending)).toBe(false);
    expect(hasLiveOffers(TEST_OFFERS)).toBe(true);
  });

  it("offers a course after a failed run and equipment after a passed one", () => {
    for (const placement of ["quiz_results", "trail_debrief"] as const) {
      expect(ids(offersFor(placement, { passed: false }, TEST_OFFERS))).toEqual(
        ["test-course"],
      );
      expect(ids(offersFor(placement, { passed: true }, TEST_OFFERS))).toEqual([
        "test-drone",
      ]);
    }
  });

  it("keeps equipment off the study pages", () => {
    expect(ids(offersFor("practice", {}, TEST_OFFERS))).toEqual([
      "test-course",
      "test-book",
    ]);
  });

  it("gives a post one study offer, never equipment", () => {
    expect(ids(offersFor("blog", {}, TEST_OFFERS))).toEqual(["test-course"]);
    const equipment = TEST_OFFERS.filter((o) => o.category === "drone");
    expect(offersFor("blog", {}, equipment)).toEqual([]);
  });

  it("lists everything on the gear page", () => {
    expect(offersFor("gear", {}, TEST_OFFERS)).toHaveLength(3);
  });

  it("respects an offer's own placements", () => {
    const only = TEST_OFFERS.map((offer) => ({
      ...offer,
      placements: ["gear" as const],
    }));
    expect(offersFor("practice", {}, only)).toEqual([]);
  });
});

describe("the shipped catalog", () => {
  // `zh.ts` has the same keys, or it does not compile.
  it("has every blurb translated", () => {
    expect(
      OFFERS.map((offer) => offer.blurb).filter(
        (blurb) => !Object.hasOwn(ES, blurb),
      ),
    ).toEqual([]);
  });

  it("has unique ids and only https links", () => {
    expect(new Set(ids(OFFERS)).size).toBe(OFFERS.length);
    for (const { url } of OFFERS) {
      if (url !== null) expect(new URL(url).protocol).toBe("https:");
    }
  });
});
