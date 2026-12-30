/**
 * The shape of the FAA's Unmanned Aircraft General - Small (UAG) test.
 *
 * Source: PSI's Applicant Information Bulletin, effective September 29, 2025,
 * "Test Specifications". https://media.psiexams.com/faa/UAG_Information_Bulletin.pdf
 * It gives 60 scored questions, 120 minutes, 70% to pass, and the five weights.
 * The real test adds five unscored questions; this one leaves them out.
 *
 * The percentage table in the FAA's older Airman Certification Standards is out
 * of date. Do not "correct" these figures to match it.
 */
export const EXAM_MINUTES = 120;
export const EXAM_PASS_PERCENT = 70;

export interface ExamAreaPlan {
  name: string;
  /** Questions drawn, being the published percentage of 60. */
  items: number;
  /** The bank's domains that belong to it. */
  domains: readonly string[];
}

export const EXAM_AREAS: readonly ExamAreaPlan[] = [
  {
    name: "Regulations",
    items: 29, // 48%
    // The rule for flying at night is 14 CFR 107.29.
    domains: ["Regulations", "Night operations"],
  },
  {
    name: "Airspace",
    items: 12, // 20%
    domains: ["Airspace classification"],
  },
  {
    name: "Weather",
    items: 3, // 5%
    domains: ["Weather sources"],
  },
  {
    name: "Loading and performance",
    items: 1, // 2%
    domains: ["Loading and performance"],
  },
  {
    name: "Operations",
    items: 15, // 25%
    domains: [
      "Airport operations",
      "Crew resource management",
      "Decision-making",
      "Emergency procedures",
      "Maintenance",
      "Physiological effects",
      "Radio procedures",
    ],
  },
];

export const EXAM_ITEMS = EXAM_AREAS.reduce((sum, area) => sum + area.items, 0);

export interface ExamDraw {
  id: string;
  area: string;
}

/**
 * Picks which questions go in an exam.
 *
 * `pool` must already be in the order to deal it, which the caller shuffles. An area with too few questions is
 * made up from the others, so an exam is always full length when the bank can
 * fill one; `standIns` says how many were, and the page tells the candidate.
 */
export function drawExam(
  pool: readonly { id: string; domain: string | null }[],
): {
  drawn: ExamDraw[];
  standIns: number;
} {
  const areaOf = new Map(
    EXAM_AREAS.flatMap((area) => area.domains.map((d) => [d, area.name])),
  );
  const left = new Map(EXAM_AREAS.map((area) => [area.name, area.items]));
  const drawn: ExamDraw[] = [];
  const spare: ExamDraw[] = [];

  for (const { id, domain } of pool) {
    // An unclassified question could belong to any area, so it is not used.
    const area = domain ? areaOf.get(domain) : undefined;
    if (!area) continue;
    const wanted = left.get(area)!;
    if (wanted > 0) {
      left.set(area, wanted - 1);
      drawn.push({ id, area });
    } else {
      spare.push({ id, area });
    }
  }

  const standIns = spare.slice(0, EXAM_ITEMS - drawn.length);
  return { drawn: [...drawn, ...standIns], standIns: standIns.length };
}
