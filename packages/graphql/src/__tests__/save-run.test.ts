import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import {
  questions,
  trailRuns,
  userResponses,
  users,
  type QuestionRow,
  type UserRow,
} from "@quiz/db";
import { resetRateLimits, SAVE_RUN_RULE } from "../rate-limit";
import { MAX_RUN_SIZE } from "../run-size";
import { trailDateFor } from "../trail/route";
import { createHarness, type TestHarness } from "./harness";

const SAVE = /* GraphQL */ `
  mutation SaveRun($input: SaveRunInput!) {
    saveRun(input: $input) {
      saved
      correct
      points
    }
  }
`;

const SUBMIT = /* GraphQL */ `
  mutation SubmitAnswer($questionId: ID!, $selectedAnswer: String!) {
    submitAnswer(questionId: $questionId, selectedAnswer: $selectedAnswer) {
      isCorrect
    }
  }
`;

type Answer = { questionId: string; selectedAnswer: string };
type Result = { saveRun: { saved: boolean; correct: number; points: number } };

describe("saveRun", () => {
  let h: TestHarness;
  let editor: UserRow;
  let bank: QuestionRow[];

  beforeAll(async () => {
    h = await createHarness();
    editor = await h.createUser({ role: "EDITOR" });
    bank = await h.db
      .insert(questions)
      .values(
        [5, 3, 2].map((points) => ({
          prompt: "p",
          questionText: "q",
          answers: ["a", "b"],
          correctAnswer: "a",
          points,
          createdBy: editor.id,
        })),
      )
      .returning();
  });
  afterAll(() => h.close());
  beforeEach(() => resetRateLimits());

  /** Right, wrong, right: 2 correct for 7 points. */
  const mixed = (): Answer[] =>
    ["a", "b", "a"].map((selectedAnswer, i) => ({
      questionId: bank[i]!.id,
      selectedAnswer,
    }));

  const trail = (overrides: Record<string, unknown> = {}) => ({
    trailDate: trailDateFor(new Date()),
    legsReached: 8,
    completed: true,
    batteryLeft: 60,
    airframeLeft: 80,
    correct: 2,
    total: 3,
    ...overrides,
  });

  const save = (user: UserRow, input: Record<string, unknown>) =>
    h.execute<Result>(SAVE, { token: h.tokenFor(user), variables: { input } });

  const rowOf = async (user: UserRow) => {
    const [row] = await h.db.select().from(users).where(eq(users.id, user.id));
    return row!;
  };
  const responsesOf = (user: UserRow) =>
    h.db.select().from(userResponses).where(eq(userResponses.userId, user.id));
  const daysOf = (user: UserRow) =>
    h.db.select().from(trailRuns).where(eq(trailRuns.userId, user.id));

  const counters = (row: UserRow) => ({
    score: row.score,
    answered: row.questionsAnswered,
    correct: row.questionsCorrect,
    incorrect: row.questionsIncorrect,
    streak: row.consecutiveLoginDays,
  });

  it("leaves the same record as answering while signed in", async () => {
    const [saver, player] = [await h.createUser(), await h.createUser()];

    const res = await save(saver, { runId: randomUUID(), answers: mixed() });
    expect(res.errors).toEqual([]);
    expect(res.data?.saveRun).toEqual({ saved: true, correct: 2, points: 7 });

    for (const variables of mixed()) {
      await h.execute(SUBMIT, { token: h.tokenFor(player), variables });
    }

    expect(counters(await rowOf(saver))).toEqual(counters(await rowOf(player)));
    const shape = (rows: Awaited<ReturnType<typeof responsesOf>>) =>
      rows
        .map((r) => [r.questionId, r.selectedAnswer, r.isCorrect].join())
        .sort();
    expect(shape(await responsesOf(saver))).toEqual(
      shape(await responsesOf(player)),
    );
  });

  it("continues a streak from yesterday", async () => {
    const user = await h.createUser();
    await h.db
      .update(users)
      .set({
        consecutiveLoginDays: 4,
        lastLoginDate: new Date(Date.now() - 86_400_000),
      })
      .where(eq(users.id, user.id));

    await save(user, { runId: randomUUID(), answers: mixed() });
    expect((await rowOf(user)).consecutiveLoginDays).toBe(5);
  });

  it("counts a run once however often it is sent", async () => {
    const user = await h.createUser();
    const input = { runId: randomUUID(), answers: mixed() };

    await Promise.all([save(user, input), save(user, input)]);
    const again = await save(user, input);

    expect(again.data?.saveRun).toEqual({
      saved: false,
      correct: 0,
      points: 0,
    });
    expect(await responsesOf(user)).toHaveLength(3);
    expect(counters(await rowOf(user))).toMatchObject({
      score: 7,
      answered: 3,
    });
  });

  it("keeps two accounts apart when they send the same run id", async () => {
    const [one, two] = [await h.createUser(), await h.createUser()];
    const input = { runId: randomUUID(), answers: mixed() };

    await save(one, input);
    expect((await save(two, input)).data?.saveRun.saved).toBe(true);
    expect((await rowOf(two)).score).toBe(7);
  });

  it("files a trail run with its answers", async () => {
    const user = await h.createUser();
    const res = await save(user, {
      runId: randomUUID(),
      answers: mixed(),
      trail: trail(),
    });

    expect(res.data?.saveRun).toEqual({ saved: true, correct: 2, points: 7 });
    expect(await daysOf(user)).toMatchObject([trail()]);
  });

  it("files a trail nobody answered on", async () => {
    const user = await h.createUser();
    const res = await save(user, {
      runId: randomUUID(),
      answers: [],
      trail: trail({ completed: false, correct: 0 }),
    });

    expect(res.data?.saveRun).toEqual({ saved: true, correct: 0, points: 0 });
    expect(await daysOf(user)).toHaveLength(1);
    expect((await rowOf(user)).questionsAnswered).toBe(0);
  });

  /** Otherwise signing out and flying again is worth points. */
  it("saves nothing when the day was already flown", async () => {
    const user = await h.createUser();
    await save(user, { runId: randomUUID(), answers: [], trail: trail() });

    const res = await save(user, {
      runId: randomUUID(),
      answers: mixed(),
      trail: trail({ batteryLeft: 100 }),
    });

    expect(res.data?.saveRun).toEqual({ saved: false, correct: 0, points: 0 });
    expect(await responsesOf(user)).toHaveLength(0);
    expect(await daysOf(user)).toMatchObject([{ batteryLeft: 60 }]);
  });

  it.each([
    ["a closed trail", { trailDate: "2020-01-01" }, /no longer open/i],
    ["impossible figures", { batteryLeft: 101 }, /between 0 and 100/i],
  ])("refuses %s and keeps none of it", async (_name, overrides, message) => {
    const user = await h.createUser();
    const res = await save(user, {
      runId: randomUUID(),
      answers: mixed(),
      trail: trail(overrides),
    });

    expect(res.errors[0]?.message).toMatch(message);
    expect(await responsesOf(user)).toHaveLength(0);
  });

  it("skips what cannot be graded and counts a repeat once", async () => {
    const user = await h.createUser();
    const res = await save(user, {
      runId: randomUUID(),
      answers: [
        { questionId: bank[0]!.id, selectedAnswer: "b" },
        // The first answer stands: a second could be the corrected one.
        { questionId: bank[0]!.id, selectedAnswer: "a" },
        { questionId: bank[1]!.id, selectedAnswer: "never offered" },
        { questionId: randomUUID(), selectedAnswer: "a" },
        { questionId: "not-an-id", selectedAnswer: "a" },
        { questionId: bank[2]!.id, selectedAnswer: "a" },
      ],
    });

    expect(res.data?.saveRun).toEqual({ saved: true, correct: 1, points: 2 });
    expect(await responsesOf(user)).toHaveLength(2);
  });

  it("requires a logged-in user", async () => {
    const res = await h.execute(SAVE, {
      variables: { input: { runId: randomUUID(), answers: mixed() } },
    });
    expect(res.errors[0]?.message).toBe(
      "Authorization header must be provided",
    );
  });

  it("refuses a malformed run id and an oversized run", async () => {
    const user = await h.createUser();
    const bad = await save(user, { runId: "1", answers: mixed() });
    expect(bad.errors[0]?.extensions?.code).toBe("BAD_USER_INPUT");

    const long = await save(user, {
      runId: randomUUID(),
      answers: Array.from({ length: MAX_RUN_SIZE + 1 }, () => mixed()[0]),
    });
    expect(long.errors[0]?.message).toContain(`cannot exceed ${MAX_RUN_SIZE}`);
  });

  it("serves, saves and grades a run of the whole bank", async () => {
    const user = await h.createUser();
    const domain = "Whole bank";
    await h.db.insert(questions).values(
      Array.from({ length: MAX_RUN_SIZE }, (_, i) => ({
        prompt: "p",
        questionText: `Question ${i}`,
        answers: ["a", "b"],
        correctAnswer: "a",
        points: 1,
        domain,
        createdBy: editor.id,
      })),
    );
    const served = await h.execute<{ sampleQuestions: { id: string }[] }>(
      `query ($limit: Int, $domain: String) {
        sampleQuestions(limit: $limit, domain: $domain) { id }
      }`,
      { variables: { limit: MAX_RUN_SIZE, domain } },
    );
    const answers = served.data!.sampleQuestions.map(({ id }) => ({
      questionId: id,
      selectedAnswer: "a",
    }));
    expect(answers).toHaveLength(MAX_RUN_SIZE);

    const res = await save(user, { runId: randomUUID(), answers });
    expect(res.data?.saveRun).toEqual({
      saved: true,
      correct: MAX_RUN_SIZE,
      points: MAX_RUN_SIZE,
    });
    const graded = await h.execute<{ gradeAnswers: unknown[] }>(
      `mutation ($answers: [AnswerInput!]!) {
        gradeAnswers(answers: $answers) { isCorrect }
      }`,
      { variables: { answers } },
    );
    expect(graded.data?.gradeAnswers).toHaveLength(MAX_RUN_SIZE);
  });

  it("limits how many runs an account can save in a minute", async () => {
    const user = await h.createUser();
    for (let i = 0; i < SAVE_RUN_RULE.limit; i++) {
      const res = await save(user, { runId: randomUUID(), answers: mixed() });
      expect(res.errors).toEqual([]);
    }
    const res = await save(user, { runId: randomUUID(), answers: mixed() });
    expect(res.errors[0]?.message).toMatch(/too many requests/i);
  });
});
