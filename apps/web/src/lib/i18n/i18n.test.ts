import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import bankFile from "@/content/bank.es.json";
import story from "@/content/trail.es.json";
import {
  BEATS,
  MISSIONS,
  UNCHARTED,
} from "../../../../../packages/graphql/src/trail/narrative";
import { TERRAIN } from "../../../../../packages/graphql/src/trail/route";
import { ES } from "./es";
import { alternatesFor, localeOf, localePath, switchLanguage } from "./locale";
import { translateName, translator } from "./translate";

const bank: Record<string, string> = bankFile;
const seeds = ["seed-questions.json", "seed-questions-authored.json"].flatMap(
  (file) =>
    JSON.parse(
      readFileSync(join(process.cwd(), "../../scripts", file), "utf8"),
    ) as {
      prompt: string;
      questionText: string;
      answers: string[];
      hint: string | null;
      explanation?: string | null;
      domain?: string | null;
    }[],
);

describe("addresses", () => {
  it.each([
    ["/", "/es"],
    ["/quiz", "/es/quiz"],
    ["/quiz?domain=Regulations", "/es/quiz?domain=Regulations"],
    ["/practice/regulations", "/es/practice/regulations"],
    ["/blog", "/es/blog"],
    ["/blog/remote-id-basics", "/es/blog/remote-id-basics"],
    // Not translated, so the link leads to the English page.
    ["/gear", "/gear"],
    ["/login", "/es/login"],
  ])("%s is %s in Spanish", (href, spanish) => {
    expect(localePath(href, "es")).toBe(spanish);
    expect(localePath(href, "en")).toBe(href);
  });

  it.each([
    ["/", "/es"],
    ["/es", "/"],
    ["/es/practice/weather-sources", "/practice/weather-sources"],
    ["/exam", "/es/exam"],
    ["/gear", "/es"],
  ])("switching language on %s goes to %s", (from, to) => {
    expect(switchLanguage(from)).toBe(to);
  });

  it("does not take /essay for Spanish", () => {
    expect(localeOf("/essay")).toBe("en");
    expect(localeOf("/es/quiz")).toBe("es");
  });

  it("names both languages from either page", () => {
    const { languages } = alternatesFor("/exam", "en");
    expect(alternatesFor("/exam", "es").languages).toEqual(languages);
    expect(languages).toMatchObject({ en: "/exam", es: "/es/exam" });
  });
});

describe("the interface text", () => {
  const holes = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();

  it("keeps every placeholder", () => {
    for (const [en, es] of Object.entries(ES))
      expect(holes(es), en).toEqual(holes(en));
  });

  it("fills them", () => {
    expect(translator("es")("Retry {n} Missed", { n: 3 })).toBe(
      "Repetir 3 falladas",
    );
    expect(translator("en")("Retry {n} Missed", { n: 3 })).toBe(
      "Retry 3 Missed",
    );
  });

  it("leaves a name it does not know alone", () => {
    expect(translateName("toString", "es")).toBe("toString");
  });

  it("covers every topic in the bank", () => {
    for (const { domain } of seeds)
      if (domain) expect(Object.keys(ES)).toContain(domain);
  });
});

describe("the trail", () => {
  it("has every line of its story, and every terrain, in Spanish", () => {
    const lines = [
      ...MISSIONS.flat(),
      ...Object.values(BEATS).flat(2),
      ...UNCHARTED,
      ...Object.values(TERRAIN).map(({ terrain }) => terrain),
    ];
    const known = Object.keys(story);
    expect(lines.filter((line) => !known.includes(line))).toEqual([]);
    expect(known.filter((line) => !lines.includes(line))).toEqual([]);
  });
});

describe("the translated bank", () => {
  it("covers every seeded question", () => {
    const missing = seeds.flatMap((q) =>
      [q.prompt, q.questionText, q.hint, q.explanation, ...q.answers].filter(
        (text) => text && !bank[text],
      ),
    );
    expect(missing).toEqual([]);
  });

  it("keeps the answers to a question apart", () => {
    for (const { questionText, answers } of seeds)
      expect(new Set(answers.map((a) => bank[a])).size, questionText).toBe(
        answers.length,
      );
  });

  // A wrong limit is the worst thing a translation could teach.
  it("keeps every number", () => {
    const numbers = (text: string) =>
      (text.match(/\d+(?:[.,]\d+)*/g) ?? []).sort();
    for (const [en, es] of Object.entries(bank))
      expect(numbers(es), en).toEqual(numbers(en));
  });
});
