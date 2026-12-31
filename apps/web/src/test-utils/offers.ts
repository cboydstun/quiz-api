import type { Offer } from "@/lib/offers";

const everywhere: Offer["placements"] = [
  "quiz_results",
  "trail_debrief",
  "practice",
  "study_materials",
  "blog",
  "gear",
];

/** One live offer per category. The shipped catalog may have none. */
export const TEST_OFFERS: Offer[] = [
  {
    id: "test-course",
    category: "course",
    merchant: "Course Co",
    title: "Test course",
    blurb: "A course.",
    url: "https://course.test/?ref=1",
    placements: everywhere,
  },
  {
    id: "test-book",
    category: "book",
    merchant: "Amazon",
    title: "Test book",
    blurb: "A book.",
    url: "https://amazon.test/?tag=1",
    placements: everywhere,
  },
  {
    id: "test-drone",
    category: "drone",
    merchant: "Drone Co",
    title: "Test drone",
    blurb: "A drone.",
    url: "https://drone.test/?ref=1",
    placements: everywhere,
  },
];
