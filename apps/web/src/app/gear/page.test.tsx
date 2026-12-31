import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { Offer } from "@/lib/offers";
import { TEST_OFFERS } from "@/test-utils/offers";

let catalog: Offer[] = TEST_OFFERS;
vi.mock("@/lib/offers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/offers")>();
  const offersFor: typeof actual.offersFor = (placement, options) =>
    actual.offersFor(placement, options, catalog);
  return {
    ...actual,
    offersFor,
    hasLiveOffers: () => actual.hasLiveOffers(catalog),
  };
});
vi.mock("next/navigation", () => ({
  usePathname: () => "/gear",
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

import GearPage from "./page";

beforeEach(() => {
  catalog = TEST_OFFERS;
});

describe("GearPage", () => {
  it("lists every live offer", () => {
    render(<GearPage />);
    expect(screen.getAllByRole("link")).toHaveLength(TEST_OFFERS.length);
  });

  it("does not exist while nothing is live", () => {
    catalog = [];
    expect(() => GearPage()).toThrow("NEXT_NOT_FOUND");
  });
});
