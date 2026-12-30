import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { questions } from "@quiz/db";
import { drawExam, EXAM_AREAS, EXAM_ITEMS } from "../exam";
import { createHarness, type TestHarness } from "./harness";

const EXAM = /* GraphQL */ `
  query PracticeExam {
    practiceExam {
      minutes
      passPercent
      standIns
      questions {
        id
        questionText
        answers
        points
        area
      }
    }
  }
`;

interface ExamResult {
  practiceExam: {
    minutes: number;
    passPercent: number;
    standIns: number;
    questions: { id: string; answers: string[]; area: string }[];
  };
}

const PUBLISHED = {
  Regulations: 29,
  Airspace: 12,
  Weather: 3,
  "Loading and performance": 1,
  Operations: 15,
};

function countByArea(items: { area: string }[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const { area } of items) counts[area] = (counts[area] ?? 0) + 1;
  return counts;
}

/** Enough of every domain that no area runs short. */
const fullPool = EXAM_AREAS.flatMap((area) =>
  area.domains.flatMap((domain) =>
    Array.from({ length: 30 }, (_, i) => ({ id: `${domain}-${i}`, domain })),
  ),
);

describe("drawExam", () => {
  it("is 60 questions in the published mix", () => {
    const { drawn, standIns } = drawExam(fullPool);
    expect(EXAM_ITEMS).toBe(60);
    expect(countByArea(drawn)).toEqual(PUBLISHED);
    expect(standIns).toBe(0);
    expect(new Set(drawn.map((d) => d.id)).size).toBe(60);
  });

  it("makes up a short area from the others, and says how many", () => {
    const pool = fullPool.filter((q) => q.domain !== "Airspace classification");
    const { drawn, standIns } = drawExam(pool);
    expect(drawn).toHaveLength(60);
    expect(standIns).toBe(12);
    expect(new Set(drawn.map((d) => d.id)).size).toBe(60);
  });

  it("leaves out questions with no domain, or one no area claims", () => {
    const { drawn } = drawExam([
      { id: "a", domain: null },
      { id: "b", domain: "Somebody typed this" },
      { id: "c", domain: "Regulations" },
    ]);
    expect(drawn).toEqual([{ id: "c", area: "Regulations" }]);
  });
});

describe("practiceExam", () => {
  let h: TestHarness;

  beforeAll(async () => {
    h = await createHarness();
    const editor = await h.createUser({ role: "EDITOR" });
    await h.db.insert(questions).values(
      fullPool.map(({ id, domain }) => ({
        prompt: `prompt giving away ${id}`,
        questionText: id,
        answers: ["right", "wrong 1", "wrong 2"],
        correctAnswer: "right",
        hint: "a hint",
        points: 1,
        domain,
        createdBy: editor.id,
      })),
    );
  });
  afterAll(() => h.close());

  it("serves a whole exam with no account", async () => {
    const res = await h.execute<ExamResult>(EXAM);
    expect(res.errors).toEqual([]);
    const exam = res.data!.practiceExam;
    expect(exam).toMatchObject({ minutes: 120, passPercent: 70, standIns: 0 });
    expect(countByArea(exam.questions)).toEqual(PUBLISHED);
    expect(new Set(exam.questions.map((q) => q.id)).size).toBe(60);
  });

  it("mixes the areas together and shuffles the answers", async () => {
    const res = await h.execute<ExamResult>(EXAM);
    const items = res.data!.practiceExam.questions;
    expect(new Set(items.slice(0, 20).map((q) => q.area)).size).toBeGreaterThan(
      1,
    );
    expect(items.filter((q) => q.answers[0] === "right").length).toBeLessThan(
      40,
    );
  });

  it("is a different exam each time", async () => {
    const ids = async () =>
      (await h.execute<ExamResult>(EXAM))
        .data!.practiceExam.questions.map((q) => q.id)
        .join();
    expect(await ids()).not.toBe(await ids());
  });

  // The prompt recites the rule being asked about, so it is as good as a key.
  it.each(["correctAnswer", "explanation", "hint", "prompt"])(
    "has no %s to ask for",
    async (field) => {
      const res = await h.execute(
        `{ practiceExam { questions { ${field} } } }`,
      );
      expect(res.data).toBeNull();
      expect(JSON.stringify(res.errors)).toContain(field);
    },
  );
});
