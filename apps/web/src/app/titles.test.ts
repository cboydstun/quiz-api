import type { Metadata } from "next";
import { expect, it, vi } from "vitest";
import { EXAM_AREAS } from "@quiz/graphql";
import { SITE_NAME } from "@/lib/site";

const DOMAINS = EXAM_AREAS.flatMap((area) => [...area.domains]);
vi.mock("next/font/google", () => ({
  Archivo: () => ({}),
  JetBrains_Mono: () => ({}),
}));
vi.mock("@/lib/server/bank", () => ({ listDomains: async () => DOMAINS }));

import { pageTitle } from "@/lib/i18n/metadata";
import { practiceDomainMetadata } from "@/views/PracticeDomainView";
import { practiceTestMetadata } from "@/views/PracticeTestView";
import { metadata as esExam } from "./es/exam/layout";
import { metadata as esHome } from "./es/page";
import { metadata as esQuiz } from "./es/quiz/layout";
import { metadata as zhExam } from "./zh/exam/layout";
import { metadata as zhHome } from "./zh/page";
import { metadata as zhQuiz } from "./zh/quiz/layout";
import { metadata as exam } from "./exam/layout";
import { metadata as home } from "./layout";
import { metadata as practice } from "./practice/page";
import { metadata as quiz } from "./quiz/layout";

/** What the browser and a search result are given. */
function shown({ title }: Metadata): string {
  if (typeof title === "string") return `${title} · ${SITE_NAME}`;
  if (title && "absolute" in title) return title.absolute!;
  return (title as { default: string }).default;
}

it("gives each page people search for a title of its own, short enough to show", async () => {
  const pages = [
    home,
    quiz,
    exam,
    practice,
    practiceTestMetadata("en"),
    esHome,
    esQuiz,
    esExam,
    practiceTestMetadata("es"),
    zhHome,
    zhQuiz,
    zhExam,
    practiceTestMetadata("zh"),
  ];
  for (const domain of DOMAINS) {
    const slug = domain.toLowerCase().replace(/[^a-z]+/g, "-");
    pages.push(await practiceDomainMetadata(slug, "en"));
    pages.push(await practiceDomainMetadata(slug, "es"));
    pages.push(await practiceDomainMetadata(slug, "zh"));
  }
  const titles = pages.map(shown);
  expect(new Set(titles).size).toBe(titles.length);
  expect(titles.filter((title) => title.length > 65)).toEqual([]);
});

it("ends a title with the site's name only where there is room", () => {
  expect(pageTitle("Part 107 Flash Cards")).toBe("Part 107 Flash Cards");
  const long = "Part 107 Practice Test: 60 Questions and Answers";
  expect(pageTitle(long)).toEqual({ absolute: long });
});
