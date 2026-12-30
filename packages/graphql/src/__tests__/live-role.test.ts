import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { eq } from "drizzle-orm";
import { questions, users, type Role, type UserRow } from "@quiz/db";
import { createHarness, type TestHarness } from "./harness";
import { resetRateLimits } from "../rate-limit";

const LOGS_OUT = /unauthorized|unauthenticated/i;
const ID = "00000000-0000-4000-8000-000000000000";
const QUESTION_INPUT = `{ prompt: "p", questionText: "q", answers: ["a", "b"], correctAnswer: "a" }`;

const register = (role: Role) => `mutation {
  register(input: { username: "made-by-admin", email: "made@example.com", password: "password123", role: ${role} }) {
    token
  }
}`;

/** Every operation that needs a role, and the least role that passes it. */
const GUARDED: [string, Role, string][] = [
  ["register with a role", "ADMIN", register("ADMIN")],
  ["users", "ADMIN", "{ users { id } }"],
  ["user", "ADMIN", `{ user(id: "${ID}") { id } }`],
  [
    "changeUserRole",
    "ADMIN",
    `mutation { changeUserRole(userId: "${ID}", newRole: EDITOR) { id } }`,
  ],
  ["deleteUser", "ADMIN", `mutation { deleteUser(userId: "${ID}") }`],
  [
    "updateLoginStreak for someone else",
    "ADMIN",
    `mutation { updateLoginStreak(userId: "${ID}") { id } }`,
  ],
  [
    "createQuestion",
    "EDITOR",
    `mutation { createQuestion(input: ${QUESTION_INPUT}) { id } }`,
  ],
  [
    "updateQuestion",
    "EDITOR",
    `mutation { updateQuestion(id: "${ID}", input: ${QUESTION_INPUT}) { id } }`,
  ],
  ["deleteQuestion", "EDITOR", `mutation { deleteQuestion(id: "${ID}") }`],
  ["the answer key", "EDITOR", "{ questions { id correctAnswer } }"],
];

/**
 * A token lasts thirty days and carries the role it was issued with. What the
 * caller may do has to come from the account as it is now.
 */
describe("authorization follows the account, not the token", () => {
  let h: TestHarness;

  beforeAll(async () => {
    h = await createHarness();
    const author = await h.createUser({ role: "EDITOR" });
    await h.db.insert(questions).values(
      ["one", "two", "three"].map((questionText) => ({
        prompt: "p",
        questionText,
        answers: ["a", "b"],
        correctAnswer: "a",
        createdBy: author.id,
      })),
    );
  });
  afterAll(() => h.close());
  beforeEach(() => resetRateLimits());

  const demote = (user: UserRow) =>
    h.db.update(users).set({ role: "USER" }).where(eq(users.id, user.id));

  it.each(GUARDED)("refuses a demoted caller: %s", async (_n, role, query) => {
    const user = await h.createUser({ role });
    const token = h.tokenFor(user);
    await demote(user);

    const res = await h.execute(query, { token });
    expect(res.errors[0]?.message).toMatch(/forbidden/i);
    // Demoted is not logged out.
    expect(res.errors[0]?.message).not.toMatch(LOGS_OUT);
  });

  it.each([
    ...GUARDED,
    ["me", "USER", "{ me { id } }"] as [string, Role, string],
    [
      "submitAnswer",
      "USER",
      `mutation { submitAnswer(questionId: "${ID}", selectedAnswer: "a") { success } }`,
    ] as [string, Role, string],
  ])("signs out a deleted caller: %s", async (_n, role, query) => {
    const user = await h.createUser({ role });
    const token = h.tokenFor(user);
    await h.db.delete(users).where(eq(users.id, user.id));

    const res = await h.execute(query, { token });
    expect(res.errors[0]?.message).toMatch(LOGS_OUT);
  });

  it("honours a promotion without a new sign-in", async () => {
    const user = await h.createUser({ role: "USER" });
    const token = h.tokenFor(user);
    await h.db
      .update(users)
      .set({ role: "ADMIN" })
      .where(eq(users.id, user.id));

    expect((await h.execute("{ users { id } }", { token })).errors).toEqual([]);
  });

  it.each(["ADMIN", "SUPER_ADMIN"] as Role[])(
    "never lets register create a SUPER_ADMIN, even for %s",
    async (role) => {
      const token = h.tokenFor(await h.createUser({ role }));
      const res = await h.execute(register("SUPER_ADMIN"), { token });

      expect(res.errors[0]?.message).toMatch(/forbidden/i);
      const made = await h.db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, "made@example.com"));
      expect(made).toEqual([]);
    },
  );

  /** correctAnswer checks the role on every row of the list. */
  it("looks the caller up once for a whole question list", async () => {
    const token = h.tokenFor(await h.createUser({ role: "EDITOR" }));
    const select = vi.spyOn(h.db, "select");

    const res = await h.execute<{ questions: unknown[] }>(
      "{ questions { id correctAnswer createdBy { id } } }",
      { token },
    );
    expect(res.errors).toEqual([]);
    expect(res.data?.questions.length).toBeGreaterThanOrEqual(3);
    // One for the caller, one for the joined list.
    expect(select).toHaveBeenCalledTimes(2);
    select.mockRestore();
  });

  it("shows an author's name and nothing else about them", async () => {
    const reader = h.tokenFor(await h.createUser());

    for (const field of ["email", "role", "lastLoginDate"]) {
      const res = await h.execute(`{ questions { createdBy { ${field} } } }`, {
        token: reader,
      });
      expect(res.errors[0]?.message).toMatch(/cannot query field/i);
    }
  });

  it("names an author who never chose a username", async () => {
    const nameless = await h.createUser({ username: null, role: "EDITOR" });
    await h.db.insert(questions).values({
      prompt: "p",
      questionText: "by nobody",
      answers: ["a", "b"],
      correctAnswer: "a",
      createdBy: nameless.id,
    });

    const res = await h.execute<{
      questions: { createdBy: { id: string; username: string } }[];
    }>("{ questions { createdBy { id username } } }", {
      token: h.tokenFor(await h.createUser()),
    });
    expect(res.errors).toEqual([]);
    expect(
      res.data?.questions.find((q) => q.createdBy.id === nameless.id)?.createdBy
        .username,
    ).toMatch(/^Operator [0-9A-F]{4}$/);
  });
});

describe("query shape limits", () => {
  let h: TestHarness;
  beforeAll(async () => {
    h = await createHarness();
  });
  afterAll(() => h.close());

  it("refuses a request that repeats a field under many aliases", async () => {
    const fields = Array.from({ length: 6 }, (_, i) => `a${i}: userCount`);
    const res = await h.execute(`{ ${fields.join(" ")} }`);

    const ordinary = await h.execute("{ notAField }");
    expect(res.status).toBe(ordinary.status);
    expect(res.status).toBeLessThan(500);
    expect(res.errors[0]?.message).toMatch(/aliases limit/i);
    expect(res.errors[0]?.message).not.toMatch(LOGS_OUT);
  });

  it("allows the deepest query the app sends", async () => {
    const res = await h.execute(
      "{ dailyTrail { date legs { index questions { id answers } } } }",
    );
    expect(res.errors).toEqual([]);
  });
});
