import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import bankFile from "@/content/bank.es.json";
import chineseBank from "@/content/bank.zh.json";
import story from "@/content/trail.es.json";
import chineseStory from "@/content/trail.zh.json";
import {
  BEATS,
  MISSIONS,
  UNCHARTED,
} from "../../../../../packages/graphql/src/trail/narrative";
import { TERRAIN } from "../../../../../packages/graphql/src/trail/route";
import { ES } from "./es";
import { alternatesFor, localeOf, localePath, switchLanguage } from "./locale";
import { DICTIONARIES, translateName, translator } from "./translate";

const banks: [string, Record<string, string>][] = [
  ["Spanish", bankFile],
  ["Chinese", chineseBank],
];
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

/**
 * Old wording kept while a correction reaches the live bank, so that its page
 * is never without a translation. Empty again once the correction is live.
 */
const ROLLING_OUT: string[] = [];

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
    expect(switchLanguage(from, from.startsWith("/es") ? "en" : "es")).toBe(to);
  });

  it.each([
    ["/", "/zh"],
    ["/?a=1", "/zh?a=1"],
    ["/quiz?domain=Regulations", "/zh/quiz?domain=Regulations"],
    ["/share/quiz-8-10-hard", "/zh/share/quiz-8-10-hard"],
    // Posts have no Chinese.
    ["/blog", "/blog"],
    ["/blog/remote-id-basics", "/blog/remote-id-basics"],
    ["/gear", "/gear"],
  ])("%s is %s in Chinese", (href, chinese) => {
    expect(localePath(href, "zh")).toBe(chinese);
  });

  it.each([
    ["/es/quiz", "zh", "/zh/quiz"],
    ["/zh/quiz", "es", "/es/quiz"],
    ["/zh/practice/weather-sources/2", "en", "/practice/weather-sources/2"],
    ["/zh", "en", "/"],
    ["/es/blog/remote-id-basics", "zh", "/zh"],
    ["/blog", "zh", "/zh"],
  ] as const)("switching %s to %s goes to %s", (from, language, to) => {
    expect(switchLanguage(from, language)).toBe(to);
  });

  it("does not take /essay for Spanish", () => {
    expect(localeOf("/essay")).toBe("en");
    expect(localeOf("/es/quiz")).toBe("es");
    expect(localeOf("/zhuhai")).toBe("en");
    expect(localeOf("/zh")).toBe("zh");
  });

  it("names every language from any page", () => {
    const { languages } = alternatesFor("/exam", "en");
    expect(alternatesFor("/exam", "es").languages).toEqual(languages);
    expect(languages).toEqual({
      en: "/exam",
      es: "/es/exam",
      "zh-Hans": "/zh/exam",
      "x-default": "/exam",
    });
  });

  it("does not claim a Chinese version of a post", () => {
    expect(alternatesFor("/blog", "en").languages).toEqual({
      en: "/blog",
      es: "/es/blog",
      "x-default": "/blog",
    });
  });
});

describe("the interface text", () => {
  const holes = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();

  it("keeps every placeholder", () => {
    for (const dictionary of Object.values(DICTIONARIES))
      for (const [en, text] of Object.entries(dictionary))
        expect(holes(text), en).toEqual(holes(en));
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
  it.each([
    ["Spanish", story],
    ["Chinese", chineseStory],
  ])("has every line of its story, and every terrain, in %s", (_, text) => {
    const lines = [
      ...MISSIONS.flat(),
      ...Object.values(BEATS).flat(2),
      ...UNCHARTED,
      ...Object.values(TERRAIN).map(({ terrain }) => terrain),
    ];
    const known = Object.keys(text);
    expect(lines.filter((line) => !known.includes(line))).toEqual([]);
    expect(known.filter((line) => !lines.includes(line))).toEqual([]);
  });
});

describe.each(banks)("the bank in %s", (language, bank) => {
  it("covers every seeded question", () => {
    const missing = seeds.flatMap((q) =>
      [q.prompt, q.questionText, q.hint, q.explanation, ...q.answers].filter(
        (text) => text && !bank[text],
      ),
    );
    expect(missing).toEqual([]);
  });

  // A wording left behind reads like a live question that is wrong.
  it("holds nothing the bank no longer says", () => {
    const said = new Set(
      seeds.flatMap((q) => [
        q.prompt,
        q.questionText,
        q.hint,
        q.explanation,
        ...q.answers,
      ]),
    );
    expect(
      Object.keys(bank).filter(
        (text) => !said.has(text) && !ROLLING_OUT.includes(text),
      ),
    ).toEqual([]);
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
    // Chinese numbers its months, which English names.
    const months = / ?\b(?:1[0-2]|[1-9]) 月/g;
    for (const [en, text] of Object.entries(bank))
      expect(
        numbers(language === "Chinese" ? text.replace(months, "") : text),
        en,
      ).toEqual(numbers(en));
  });
});

describe("the bank in Chinese", () => {
  it("translates what the Spanish one does", () => {
    expect(Object.keys(chineseBank)).toEqual(Object.keys(bankFile));
  });

  it("leaves only codes, numbers and addresses as they were", () => {
    const left = Object.entries(chineseBank).filter(
      ([, text]) => !/\p{Script=Han}/u.test(text),
    );
    for (const [en, text] of left) expect(text).toBe(en);
    expect(left.filter(([en]) => / [a-z]+ /.test(en))).toEqual([]);
  });

  it("names the right month", () => {
    const MONTHS =
      "January February March April May June July August September October November December".split(
        " ",
      );
    for (const [en, text] of Object.entries(chineseBank))
      for (const [, month] of text.matchAll(/(?<!\d)(1[0-2]|[1-9]) 月/g))
        expect(en).toContain(MONTHS[Number(month) - 1]);
  });
});
