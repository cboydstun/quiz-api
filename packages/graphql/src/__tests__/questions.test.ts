import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { questions } from "@quiz/db";
import { createHarness, type TestHarness } from "./harness";

const MANAGEMENT_LIST = /* GraphQL */ `
  query AllQuestions {
    questions {
      id
      prompt
      questionText
      answers
      correctAnswer
      hint
      points
      createdBy {
        id
        username
      }
    }
  }
`;

// The quiz page deliberately omits correctAnswer so grading stays server-side.
const QUIZ_LIST = /* GraphQL */ `
  query GetQuizQuestions {
    questions {
      id
      prompt
      questionText
      answers
      hint
      points
    }
  }
`;

const VALID_INPUT = {
  prompt: "Airspace",
  questionText: "What is the ceiling of Class G airspace?",
  answers: ["700 ft AGL", "1,200 ft AGL", "14,500 ft MSL", "It varies"],
  correctAnswer: "It varies",
  hint: "",
  points: 2,
};

async function seedQuestion(h: TestHarness, createdBy: string) {
  const [row] = await h.db
    .insert(questions)
    .values({ ...VALID_INPUT, hint: null, createdBy })
    .returning();
  return row!;
}

describe("questions", () => {
  let h: TestHarness;

  beforeAll(async () => {
    h = await createHarness();
  });
  afterAll(() => h.close());

  it("requires authentication to read the question bank", async () => {
    const res = await h.execute(QUIZ_LIST);
    expect(res.errors[0]?.message).toBe(
      "Authorization header must be provided",
    );
  });

  it("returns the author alongside each question in one pass", async () => {
    const author = await h.createUser({ role: "EDITOR", username: "author1" });
    await seedQuestion(h, author.id);

    // An editor, because MANAGEMENT_LIST asks for correctAnswer and the bulk
    // answer key is editors-only — see the next test.
    const res = await h.execute<{
      questions: { createdBy: { id: string; username: string } }[];
    }>(MANAGEMENT_LIST, { token: h.tokenFor(author) });

    expect(res.errors).toEqual([]);
    expect(res.data?.questions[0]?.createdBy.username).toBe("author1");
  });

  /**
   * One question's answer is the back of a flash card. Every question's
   * answers in one response is an export, and with a score-ranked public
   * leaderboard on the other end of it, that is the whole cheat.
   */
  it("refuses the whole answer key to a signed-in non-editor", async () => {
    const author = await h.createUser({ role: "EDITOR", username: "author1b" });
    await seedQuestion(h, author.id);
    const reader = await h.createUser();

    const res = await h.execute(MANAGEMENT_LIST, {
      token: h.tokenFor(reader),
    });

    expect(res.errors[0]?.message).toMatch(/forbidden/i);
    // Refusing must not log them out — they are a legitimate signed-in user.
    expect(res.errors[0]?.message).not.toMatch(/unauthorized|unauthenticated/i);
  });

  it("serves the quiz selection without the correct answer", async () => {
    const author = await h.createUser({ role: "EDITOR", username: "author2" });
    await seedQuestion(h, author.id);
    const reader = await h.createUser();

    const res = await h.execute<{ questions: Record<string, unknown>[] }>(
      QUIZ_LIST,
      { token: h.tokenFor(reader) },
    );
    expect(res.errors).toEqual([]);
    expect(res.data?.questions[0]).not.toHaveProperty("correctAnswer");
  });

  it("fetches a single question for the flash-cards page", async () => {
    const author = await h.createUser({ role: "EDITOR", username: "author3" });
    const seeded = await seedQuestion(h, author.id);
    const reader = await h.createUser();

    const res = await h.execute<{
      question: { id: string; correctAnswer: string };
    }>(
      `query GetQuestion($id: ID!) {
         question(id: $id) {
           id prompt questionText answers correctAnswer createdBy { id username }
         }
       }`,
      { token: h.tokenFor(reader), variables: { id: seeded.id } },
    );

    expect(res.errors).toEqual([]);
    expect(res.data?.question.id).toBe(seeded.id);
  });

  /**
   * The bank is locked to its sources: a question changes through
   * scripts/bank-changes.json, where the source has to be quoted.
   */
  it.each(["createQuestion", "updateQuestion", "deleteQuestion"])(
    "offers nobody %s",
    async (mutation) => {
      const owner = await h.createUser({ role: "SUPER_ADMIN" });
      const res = await h.execute(`mutation { ${mutation} }`, {
        token: h.tokenFor(owner),
      });
      expect(res.errors[0]?.message).toMatch(/cannot query field/i);
    },
  );

  it("will not delete a user who still owns questions", async () => {
    const admin = await h.createUser({ role: "ADMIN" });
    const author = await h.createUser({ role: "EDITOR", username: "author5" });
    await seedQuestion(h, author.id);

    const res = await h.execute(
      `mutation D($userId: ID!) { deleteUser(userId: $userId) }`,
      { token: h.tokenFor(admin), variables: { userId: author.id } },
    );

    // Better than letting the ON DELETE RESTRICT surface as "Unexpected error."
    expect(res.errors[0]?.message).toMatch(/still has questions/i);
  });
});
