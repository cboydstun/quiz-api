import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { questions, userResponses, type UserRow } from "@quiz/db";
import { createHarness, type TestHarness } from "./harness";

const SAMPLE = /* GraphQL */ `
  query Sample($limit: Int, $domain: String) {
    sampleQuestions(limit: $limit, domain: $domain) {
      questionText
    }
  }
`;
const EXAM = /* GraphQL */ `
  query Exam {
    practiceExam {
      questions {
        questionText
        area
      }
    }
  }
`;

/**
 * Runs were drawn blind, so a second exam repeated questions while others had
 * never come up.
 */
describe("drawing a run for someone with a history", () => {
  let h: TestHarness;
  let viewer: UserRow;
  let other: UserRow;
  const id: Record<string, string> = {};

  const answer = (
    user: UserRow,
    names: string[],
    day: number,
    selected = "a",
  ) =>
    h.db.insert(userResponses).values(
      names.map((name) => ({
        userId: user.id,
        questionId: id[name]!,
        selectedAnswer: selected,
        isCorrect: true,
        createdAt: new Date(Date.UTC(2026, 0, day)),
      })),
    );

  const names = (prefix: string, from: number, to: number) =>
    Array.from({ length: to - from }, (_, i) => `${prefix}${from + i}`);

  const sample = async (limit: number, user?: UserRow) => {
    const { data } = await h.execute<{
      sampleQuestions: { questionText: string }[];
    }>(SAMPLE, {
      variables: { limit, domain: "Regulations" },
      token: user ? h.tokenFor(user) : "",
    });
    return data!.sampleQuestions.map((q) => q.questionText);
  };

  beforeAll(async () => {
    h = await createHarness();
    viewer = await h.createUser();
    other = await h.createUser();
    const rows = await h.db
      .insert(questions)
      .values(
        [
          ...names("r", 0, 40).map((name) => [name, "Regulations"] as const),
          ...names("w", 0, 6).map((name) => [name, "Weather sources"] as const),
          // Enough of the rest that an exam needs no stand-ins.
          ...names("a", 0, 12).map(
            (name) => [name, "Airspace classification"] as const,
          ),
          ["l0", "Loading and performance"] as const,
          ...names("o", 0, 15).map((name) => [name, "Maintenance"] as const),
        ].map(([questionText, domain]) => ({
          prompt: "p",
          questionText,
          answers: ["a", "b"],
          correctAnswer: "a",
          points: 1,
          domain,
          createdBy: viewer.id,
        })),
      )
      .returning();
    for (const row of rows) id[row.questionText] = row.id;

    // r0-r4 long ago, then again lately: the last time is the one that counts.
    await answer(viewer, names("r", 0, 5), 1);
    await answer(viewer, names("r", 5, 10), 5);
    await answer(viewer, names("r", 0, 5), 20);
    // A flash card shows the answer, so it is seen as well.
    await answer(viewer, names("r", 10, 11), 20, "");
    await answer(viewer, names("w", 0, 3), 20);
    await answer(other, names("r", 11, 40), 1);
  });

  afterAll(() => h.close());

  it("deals unseen questions before any repeat", async () => {
    for (let i = 0; i < 5; i++) {
      const drawn = await sample(29, viewer);
      expect(new Set(drawn)).toEqual(new Set(names("r", 11, 40)));
    }
  });

  it("then repeats the ones seen longest ago", async () => {
    const drawn = await sample(34, viewer);
    expect(new Set(drawn)).toEqual(
      new Set(names("r", 5, 40).filter((n) => n !== "r10")),
    );
  });

  it("keeps the order random among the unseen", async () => {
    const draws = [];
    for (let i = 0; i < 4; i++) draws.push((await sample(29, viewer)).join());
    expect(new Set(draws).size).toBeGreaterThan(1);
  });

  it("draws from everything for a visitor with no account", async () => {
    const seen = new Set<string>();
    for (let i = 0; i < 12; i++) {
      for (const name of await sample(20)) seen.add(name);
    }
    expect(seen.size).toBeGreaterThan(35);
  });

  it("still deals to a token whose account id is not one of ours", async () => {
    // The backend before this one numbered its users differently.
    const old = { ...viewer, id: "64b7f0c2a1d3e4f5a6b7c8d9" };
    expect(await sample(10, old)).toHaveLength(10);
  });

  it("counts each question seen once, cards included", async () => {
    const { data } = await h.execute<{ seenCount: number }>("{ seenCount }", {
      token: h.tokenFor(viewer),
    });
    expect(data!.seenCount).toBe(14); // r0-r10 and w0-w2

    const { errors } = await h.execute("{ seenCount }");
    expect(errors[0]!.message).toMatch(
      /authorization header must be provided/i,
    );
  });

  it("does the same in each area of a practice exam", async () => {
    const { data } = await h.execute<{
      practiceExam: { questions: { questionText: string }[] };
    }>(EXAM, { token: h.tokenFor(viewer) });
    const drawn = data!.practiceExam.questions.map((q) => q.questionText);

    expect(new Set(drawn)).toEqual(
      new Set([
        ...names("r", 11, 40),
        ...names("w", 3, 6),
        ...names("a", 0, 12),
        "l0",
        ...names("o", 0, 15),
      ]),
    );
    expect(drawn).toHaveLength(60);
  });
});
