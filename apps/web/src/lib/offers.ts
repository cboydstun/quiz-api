/**
 * Affiliate offers. Adding one is an edit to OFFERS, and its blurb in Spanish
 * and Chinese (`i18n/es.ts`, `i18n/zh.ts`).
 *
 * `url` is the link the program issued. While it is null the offer renders
 * nowhere, so an entry can wait here for approval. Link straight to the
 * merchant: Amazon does not credit purchases that arrive through a redirect.
 *
 * Keep prices, ratings and "best" out of the copy. Prices go stale, and we
 * have not tested these products.
 */
export type OfferCategory = "course" | "book" | "drone" | "insurance";

export type OfferPlacement =
  | "quiz_results"
  | "trail_debrief"
  | "practice"
  | "study_materials"
  | "blog"
  | "gear";

export interface Offer {
  id: string;
  category: OfferCategory;
  merchant: string;
  title: string;
  blurb: string;
  url: string | null;
  placements: OfferPlacement[];
}

/** Ordered by category: the gear page lists them as they come. */
export const OFFERS: Offer[] = [
  {
    id: "pilot-institute-part-107",
    category: "course",
    merchant: "Pilot Institute",
    title: "Part 107 Made Easy",
    blurb: "An online course for the Part 107 knowledge test.",
    url: null,
    placements: [
      "quiz_results",
      "trail_debrief",
      "practice",
      "study_materials",
      "blog",
      "gear",
    ],
  },
  {
    id: "amazon-asa-test-prep",
    category: "book",
    merchant: "Amazon",
    title: "ASA Remote Pilot Test Prep",
    blurb: "A printed question bank and study reference.",
    url: null,
    placements: ["practice", "study_materials", "blog", "gear"],
  },
];

const STUDY: OfferCategory[] = ["course", "book"];
const EQUIPMENT: OfferCategory[] = ["drone", "insurance"];

export function hasLiveOffers(catalog: Offer[] = OFFERS): boolean {
  return catalog.some((offer) => offer.url !== null);
}

/**
 * The live offers for one placement. A finished run gets a single offer: a
 * course if it was failed, equipment if it was passed. A blog post gets one too.
 */
export function offersFor(
  placement: OfferPlacement,
  { passed = false }: { passed?: boolean } = {},
  catalog: Offer[] = OFFERS,
): Offer[] {
  const live = catalog.filter(
    (offer) => offer.url !== null && offer.placements.includes(placement),
  );
  const only = (categories: OfferCategory[]) =>
    live.filter((offer) => categories.includes(offer.category));

  switch (placement) {
    case "gear":
      return live;
    case "practice":
    case "study_materials":
      return only(STUDY);
    case "blog":
      return only(STUDY).slice(0, 1);
    case "quiz_results":
    case "trail_debrief":
      return only(passed ? EQUIPMENT : ["course"]).slice(0, 1);
  }
}
