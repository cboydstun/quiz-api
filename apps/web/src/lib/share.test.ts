import { describe, expect, it } from "vitest";
import { MAX_RUN_SIZE } from "@quiz/graphql";
import {
  RUN_MAX,
  encodeShare,
  parseShare,
  redditShareUrl,
  shareDomain,
  shareHeadline,
  shareText,
  xShareUrl,
  type ShareCard,
} from "./share";

it("allows a run as long as the server does", () => {
  expect(RUN_MAX).toBe(MAX_RUN_SIZE);
  const card = `quiz-1-${RUN_MAX}-easy`;
  expect(encodeShare(parseShare(card)!)).toBe(card);
});

const CARDS: [string, ShareCard][] = [
  [
    "quiz-8-10-hard",
    { kind: "quiz", correct: 8, total: 10, difficulty: "HARD" },
  ],
  [
    "quiz-0-200-easy-weather-sources",
    {
      kind: "quiz",
      correct: 0,
      total: 200,
      difficulty: "EASY",
      domainSlug: "weather-sources",
    },
  ],
  ["exam-48-60", { kind: "exam", correct: 48, total: 60 }],
  [
    "trail-2026-12-29-6-8-11-16-down",
    {
      kind: "trail",
      date: "2026-12-29",
      legsReached: 6,
      legs: 8,
      correct: 11,
      total: 16,
      completed: false,
    },
  ],
  [
    "record-1240-400-348",
    { kind: "record", points: 1240, answered: 400, correct: 348 },
  ],
];

describe("share links", () => {
  it.each(CARDS)("round-trips %s", (code, card) => {
    expect(encodeShare(card)).toBe(code);
    expect(parseShare(code)).toEqual(card);
  });

  it.each([
    ["nothing", ""],
    ["an unknown kind", "flight-8-10"],
    ["an exam past its length", "exam-60-61"],
    ["an exam with more correct than asked", "exam-11-10"],
    ["more correct than asked", "quiz-11-10-hard"],
    ["an empty run", "quiz-0-0-hard"],
    ["a run past the ceiling", `quiz-1-${RUN_MAX + 1}-hard`],
    ["an unknown difficulty", `quiz-8-${RUN_MAX + 1}-brutal`],
    ["a negative score", "quiz--1-10-hard"],
    ["text that is not a slug", "quiz-8-10-hard-<b>hi</b>"],
    ["an overlong slug", `quiz-8-10-hard-${"a".repeat(61)}`],
    ["a date that does not exist", "trail-2026-02-31-6-8-11-16-down"],
    ["a leg past the end", "trail-2026-12-29-9-8-11-16-down"],
    ["leg zero", "trail-2026-12-29-0-8-11-16-down"],
    ["too many legs", "trail-2026-12-29-6-9-11-16-down"],
    ["more trail answers right than given", "trail-2026-12-29-6-8-17-16-down"],
    ["an arrival short of the end", "trail-2026-12-29-6-8-11-16-arrived"],
    ["a record with no answers", "record-0-0-0"],
    ["a record above 100%", "record-10-5-6"],
    ["an absurd record", "record-99999999-5-5"],
  ])("rejects %s", (_why, code) => {
    expect(parseShare(code)).toBeNull();
  });

  it("slugs a domain filter and omits an absent one", () => {
    expect(shareDomain("Weather sources")).toEqual({
      domainSlug: "weather-sources",
    });
    expect(shareDomain(null)).toEqual({});
  });

  it("states the score in the text", () => {
    expect(shareText(CARDS[0]![1])).toBe(
      "I scored 8/10 (80%) on a HARD Part 107 practice run.",
    );
  });

  it.each(CARDS)("says %s in Spanish, with the same figures", (_code, card) => {
    const figures = (text: string) => text.match(/\d+/g);
    for (const say of [shareText, shareHeadline]) {
      const spanish = say(card, "es");
      expect(spanish).toMatch(/Parte 107/);
      expect(spanish).not.toBe(say(card));
      expect(figures(spanish)).toHaveLength(figures(say(card))!.length);
    }
  });

  it("encodes the text and link into the post URLs", () => {
    const link = "https://example.test/share/quiz-8-10-hard";
    const x = new URL(xShareUrl("80% & rising", link));
    expect(x.searchParams.get("text")).toBe("80% & rising");
    expect(x.searchParams.get("url")).toBe(link);

    const reddit = new URL(redditShareUrl("80% & rising", link));
    expect(reddit.searchParams.get("title")).toBe("80% & rising");
    expect(reddit.searchParams.get("url")).toBe(link);
  });
});
