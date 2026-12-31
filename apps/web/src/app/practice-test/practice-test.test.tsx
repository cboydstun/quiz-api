import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { EXAM_AREAS, EXAM_ITEMS } from "@quiz/graphql";

const bank = (
  JSON.parse(
    readFileSync(
      resolve(process.cwd(), "../../scripts/seed-questions-authored.json"),
      "utf8",
    ),
  ) as {
    questionText: string;
    answers: string[];
    correctAnswer: string;
    explanation: string;
    domain: string;
  }[]
).map((question, i) => ({ ...question, id: `q${i}`, hint: null }));

const rows = vi.fn();
vi.mock("@quiz/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@quiz/db")>()),
  getDb: () => ({
    select: () => ({ from: () => ({ where: async () => rows() }) }),
  }),
}));
// Each read is to reach the rows above, not the one before it.
vi.mock("@/lib/server/cache", () => ({
  cached: (_key: string, _ttl: number, read: () => unknown) => read(),
  withTimeout: (read: () => unknown) => read(),
}));

import es from "@/content/bank.es.json";
import { practiceTest } from "@/lib/server/bank";
import { PracticeTestView } from "@/views/PracticeTestView";

beforeEach(() => rows.mockReturnValue(bank));

it("is one exam in the FAA's mix", async () => {
  const areaOf = new Map(bank.map((q) => [q.id, q.domain]));
  const drawn = (await practiceTest()).map(({ id }) => areaOf.get(id)!);
  expect(drawn).toHaveLength(EXAM_ITEMS);
  for (const area of EXAM_AREAS) {
    expect(drawn.filter((d) => area.domains.includes(d))).toHaveLength(
      area.items,
    );
  }
});

it("is the same test whatever order the rows come in", async () => {
  const first = await practiceTest();
  rows.mockReturnValue([...bank].reverse());
  expect(await practiceTest()).toEqual(first);
});

it("changes at most one question when another leaves the bank", async () => {
  const before = await practiceTest();
  rows.mockReturnValue(bank.filter(({ id }) => id !== before[5]!.id));
  const after = new Set((await practiceTest()).map(({ id }) => id));
  expect(before.filter(({ id }) => !after.has(id))).toHaveLength(1);
});

it.each(["en", "es"] as const)(
  "shows every question, and a key that agrees with it (%s)",
  async (locale) => {
    const spanish: Record<string, string> = es;
    const say = (text: string) =>
      locale === "es" ? (spanish[text] ?? text) : text;
    const questions = await practiceTest();
    const { container } = render(await PracticeTestView({ locale }));

    const headings = [...container.querySelectorAll("ol > li h2")];
    expect(headings.map((h) => h.textContent)).toEqual(
      questions.map((q) => say(q.questionText)),
    );
    expect(container.querySelectorAll("details")).toHaveLength(EXAM_ITEMS);

    const key = screen
      .getByRole("heading", {
        name: locale === "es" ? "Clave de respuestas" : "Answer Key",
      })
      .closest("section")!;
    const letters = within(key)
      .getAllByRole("listitem")
      .map((item) => item.lastElementChild!.textContent!);
    questions.forEach((question, i) => {
      const place = "ABCDEFGH".indexOf(letters[i]!);
      expect(question.answers[place]).toBe(question.correctAnswer);
      const open = container.querySelectorAll("details")[i]!;
      expect(open).toHaveTextContent(
        `${letters[i]}. ${say(question.correctAnswer).replace(/\s+/g, " ").trim()}`,
      );
    });
  },
);
