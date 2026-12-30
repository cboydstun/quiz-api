import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { questions, userResponses, type UserRow } from "@quiz/db";
import { createHarness, type TestHarness } from "./harness";

const MISSED = /* GraphQL */ `
  query Missed($limit: Int) {
    missedCount
    missedQuestions(limit: $limit) {
      questionText
      answers
    }
  }
`;

interface MissedResult {
  missedCount: number;
  missedQuestions: { questionText: string; answers: string[] }[];
}

describe("reviewing past mistakes", () => {
  let h: TestHarness;
  let viewer: UserRow;
  let other: UserRow;
  const id: Record<string, string> = {};

  const answer = (
    user: UserRow,
    question: string,
    isCorrect: boolean,
    day: number,
    selectedAnswer = "x",
  ) =>
    h.db.insert(userResponses).values({
      userId: user.id,
      questionId: id[question]!,
      selectedAnswer,
      isCorrect,
      createdAt: new Date(Date.UTC(2026, 0, day)),
    });

  beforeAll(async () => {
    h = await createHarness();
    viewer = await h.createUser();
    other = await h.createUser();
    const rows = await h.db
      .insert(questions)
      .values(
        ["wrong", "fixed", "relapsed", "card", "right", "theirs", "new"].map(
          (questionText) => ({
            prompt: "p",
            questionText,
            answers: ["a", "b"],
            correctAnswer: "a",
            points: 1,
            createdBy: viewer.id,
          }),
        ),
      )
      .returning();
    for (const row of rows) id[row.questionText] = row.id;

    await answer(viewer, "wrong", false, 1);
    await answer(viewer, "wrong", false, 2);
    // Inserted newest first, so the order of rows cannot decide it.
    await answer(viewer, "fixed", true, 5);
    await answer(viewer, "fixed", false, 4);
    await answer(viewer, "relapsed", true, 1);
    await answer(viewer, "relapsed", false, 3);
    await answer(viewer, "card", false, 1, ""); // an unknown flash card
    await answer(viewer, "right", true, 1);
    await answer(other, "theirs", false, 1);
    await answer(other, "right", false, 9);
  });
  afterAll(() => h.close());

  const ask = (user: UserRow, limit?: number) =>
    h.execute<MissedResult>(MISSED, {
      token: h.tokenFor(user),
      variables: { limit },
    });

  it("is what the viewer got wrong the last time they saw it", async () => {
    const res = await ask(viewer);
    expect(res.errors).toEqual([]);
    expect(res.data!.missedQuestions.map((q) => q.questionText).sort()).toEqual(
      ["card", "relapsed", "wrong"],
    );
    expect(res.data!.missedCount).toBe(3);
  });

  it("is empty for someone with no mistakes", async () => {
    const res = await ask(await h.createUser());
    expect(res.data).toEqual({ missedCount: 0, missedQuestions: [] });
  });

  it("honours the limit, and still counts them all", async () => {
    const res = await ask(viewer, 2);
    expect(res.data!.missedQuestions).toHaveLength(2);
    expect(res.data!.missedCount).toBe(3);
  });

  it("drops a question once it is answered correctly", async () => {
    const res = await h.execute(
      `mutation ($id: ID!) {
        submitAnswer(questionId: $id, selectedAnswer: "a") { isCorrect }
      }`,
      {
        token: h.tokenFor(viewer),
        variables: { id: id.wrong },
      },
    );
    expect(res.errors).toEqual([]);
    const after = await ask(viewer);
    expect(
      after.data!.missedQuestions.map((q) => q.questionText).sort(),
    ).toEqual(["card", "relapsed"]);
  });

  it.each(["missedCount", "missedQuestions { id }"])(
    "needs an account: %s",
    async (field) => {
      const res = await h.execute(`{ ${field} }`);
      expect(res.errors[0]!.message).toBe(
        "Authorization header must be provided",
      );
    },
  );

  it("never hands over the answer key", async () => {
    const res = await h.execute(`{ missedQuestions { correctAnswer } }`, {
      token: h.tokenFor(viewer),
    });
    expect(JSON.stringify(res.errors)).toContain("correctAnswer");
  });
});
