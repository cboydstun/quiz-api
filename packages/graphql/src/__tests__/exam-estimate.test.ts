import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { questions, userResponses, type UserRow } from "@quiz/db";
import { createHarness, type TestHarness } from "./harness";

interface AreaRecord {
  area: string;
  items: number;
  answered: number;
  correct: number;
}

describe("examEstimate", () => {
  let h: TestHarness;
  let author: UserRow;
  let user: UserRow;

  beforeAll(async () => {
    h = await createHarness();
    author = await h.createUser({ role: "EDITOR" });
  });
  beforeEach(async () => {
    user = await h.createUser();
  });
  afterAll(() => h.close());

  const ask = async (domain: string | null) => {
    const [row] = await h.db
      .insert(questions)
      .values({
        prompt: "p",
        questionText: "q",
        answers: ["a", "b"],
        correctAnswer: "a",
        points: 1,
        domain,
        createdBy: author.id,
      })
      .returning();
    return row!.id;
  };
  const answer = (
    questionId: string,
    isCorrect: boolean,
    hoursAgo: number,
    selectedAnswer = isCorrect ? "a" : "b",
    userId = user.id,
  ) =>
    h.db.insert(userResponses).values({
      userId,
      questionId,
      isCorrect,
      selectedAnswer,
      createdAt: new Date(Date.now() - hoursAgo * 3_600_000),
    });
  const record = async (area: string) => {
    const res = await h.execute<{ examEstimate: AreaRecord[] }>(
      "{ examEstimate { area items answered correct } }",
      { token: h.tokenFor(user) },
    );
    expect(res.errors).toEqual([]);
    return res.data!.examEstimate.find((row) => row.area === area);
  };

  it("adds a topic to its exam area, and leaves out what has none", async () => {
    await answer(await ask("Regulations"), true, 5);
    await answer(await ask("Night operations"), false, 5);
    await answer(await ask(null), true, 5);
    await answer(await ask("Regulations"), true, 5, "a", author.id);
    expect(await record("Regulations")).toEqual({
      area: "Regulations",
      items: 29,
      answered: 2,
      correct: 1,
    });
    expect(await record("Airspace")).toMatchObject({ answered: 0, correct: 0 });
  });

  it("does not count a retry of an answer just shown", async () => {
    const id = await ask("Weather sources");
    await answer(id, false, 5);
    await answer(id, true, 4);
    expect(await record("Weather")).toMatchObject({ answered: 1, correct: 0 });
  });

  it("counts getting it right on another day", async () => {
    const id = await ask("Weather sources");
    await answer(id, false, 50);
    await answer(id, true, 2);
    expect(await record("Weather")).toMatchObject({ answered: 1, correct: 1 });
  });

  it("takes a flash card for a look at the answer, not for an answer", async () => {
    const id = await ask("Weather sources");
    await answer(id, true, 5, "");
    expect(await record("Weather")).toMatchObject({ answered: 0 });
    await answer(id, true, 4);
    expect(await record("Weather")).toMatchObject({ answered: 0 });
  });

  it("needs an account", async () => {
    const res = await h.execute("{ examEstimate { area } }");
    expect(res.errors[0]?.message).toBe(
      "Authorization header must be provided",
    );
  });
});
