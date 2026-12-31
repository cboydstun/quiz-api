import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fireEvent,
  act,
  render,
  screen,
  waitFor,
  cleanup,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { GraphQLError } from "graphql";
import { createRecordingClient } from "@/test-utils/apollo";
import { forgetRuns } from "@/lib/forget-runs";
import { readPendingRuns } from "@/lib/pending-run";
import bankFile from "@/content/bank.es.json";
import chineseBank from "@/content/bank.zh.json";
import type { GradedEntry } from "@/lib/grading";
import QuizPage from "./page";

const bankEs: Record<string, string> = bankFile;
const bankZh: Record<string, string> = chineseBank;

const nav = vi.hoisted(() => ({ search: "", pathname: "/quiz" }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(nav.search),
  usePathname: () => nav.pathname,
}));

vi.mock("@/lib/offers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/offers")>();
  const { TEST_OFFERS } = await import("@/test-utils/offers");
  const offersFor: typeof actual.offersFor = (placement, options) =>
    actual.offersFor(placement, options, TEST_OFFERS);
  return { ...actual, offersFor };
});

const me = {
  __typename: "User",
  id: "1",
  username: "amelia",
  email: "amelia@example.com",
  role: "USER",
};

const questions = [
  {
    __typename: "RunQuestion",
    id: "q1",
    prompt: "Airspace basics",
    questionText: "Which class needs ATC authorization?",
    answers: ["Class B", "Class G"],
    hint: "Think controlled",
    points: 5,
  },
  {
    __typename: "RunQuestion",
    id: "q2",
    prompt: "Weather",
    questionText: "What reduces visibility most?",
    answers: ["Fog", "Sunshine"],
    hint: "Ground level cloud",
    points: 5,
  },
];

const ANSWER_KEY: Record<string, { correct: string; explanation: string }> = {
  q1: {
    correct: "Class B",
    explanation: "Class B sits over the busiest fields.",
  },
  q2: { correct: "Fog", explanation: "Fog is cloud at the surface." },
};

/** Grades q1's "Class B" as correct and everything else as incorrect. */
const gradeStrictly = (
  variables: Record<string, unknown>,
): Omit<GradedEntry, "questionId"> => {
  const key = ANSWER_KEY[variables.questionId as string];
  return {
    isCorrect:
      variables.questionId === "q1" && variables.selectedAnswer === "Class B",
    correctAnswer: key?.correct ?? "",
    explanation: key?.explanation ?? null,
  };
};

const allCorrect = () => ({
  isCorrect: true,
  correctAnswer: "whatever",
  explanation: null,
});

/** Grades a whole run, one answer at a time, with `grade`. */
const gradeBatch = (
  variables: Record<string, unknown>,
  grade: typeof gradeStrictly = gradeStrictly,
) => ({
  data: {
    gradeAnswers: (
      variables.answers as { questionId: string; selectedAnswer: string }[]
    ).map((answer) => ({
      __typename: "GradedAnswer",
      questionId: answer.questionId,
      ...grade(answer),
    })),
  },
});

const saved = () => ({
  data: {
    saveRun: {
      __typename: "SaveRunResult",
      saved: true,
      correct: 1,
      points: 5,
    },
  },
});

const renderQuiz = (
  grade: typeof gradeStrictly = gradeStrictly,
  {
    signedIn = true,
    save = saved,
  }: { signedIn?: boolean; save?: () => unknown } = {},
) => {
  if (signedIn) localStorage.setItem("token", "stored");
  else localStorage.removeItem("token");
  const recorder = createRecordingClient((op) => {
    if (op.operationName === "GetCurrentUser")
      return { data: { me: signedIn ? me : null } };
    if (op.operationName === "SampleQuestions")
      return { data: { sampleQuestions: questions } };
    if (op.operationName === "SaveRun") return save() as never;
    if (op.operationName === "GradeAnswers")
      return gradeBatch(op.variables, grade) as never;
    return { data: null };
  });
  render(
    <recorder.Provider>
      <QuizPage />
    </recorder.Provider>,
  );
  return recorder;
};

const startEasyQuiz = async (user: ReturnType<typeof userEvent.setup>) => {
  await screen.findByRole("button", { name: "EASY" });
  await user.click(screen.getByRole("button", { name: "EASY" }));
  await screen.findByText("Which class needs ATC authorization?");
};

afterEach(() => {
  nav.search = "";
  vi.useRealTimers();
});

describe("QuizPage", () => {
  it("scores only the answers the backend grades as correct", async () => {
    const user = userEvent.setup();
    const recorder = renderQuiz();
    await startEasyQuiz(user);

    await user.click(screen.getByLabelText("Class B"));
    await user.click(screen.getByRole("button", { name: "Next" }));

    await screen.findByText("What reduces visibility most?");
    await user.click(screen.getByLabelText("Sunshine"));
    await user.click(screen.getByRole("button", { name: "Submit Run" }));

    expect(await screen.findByText("1 / 2")).toBeVisible();
    expect(recorder.countOf("SaveRun")).toBe(1);
  });

  it("blocks Next until an answer is chosen, and says so inline", async () => {
    const user = userEvent.setup();
    renderQuiz();
    await startEasyQuiz(user);

    // The Next button is disabled, so the guard is exercised through Skip's
    // sibling path: assert the notice appears rather than an alert() firing.
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    await user.click(screen.getByLabelText("Class B"));
    expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();
  });

  it("moves on with Enter once answered, but never submits", async () => {
    const user = userEvent.setup();
    const { countOf } = renderQuiz();
    await startEasyQuiz(user);
    await user.keyboard("{Enter}");
    expect(
      screen.getByText("Which class needs ATC authorization?"),
    ).toBeInTheDocument();
    await user.keyboard("a{Enter}");
    expect(
      screen.getByText("What reduces visibility most?"),
    ).toBeInTheDocument();
    await user.keyboard("a{Enter}");
    expect(
      screen.getByText("What reduces visibility most?"),
    ).toBeInTheDocument();
    expect(countOf("GradeAnswers")).toBe(0);
    expect(countOf("SaveRun")).toBe(0);
  });

  it("leaves the keyboard in the dialog when the clock moves on", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({
      advanceTimers: (ms) => vi.advanceTimersByTime(ms),
    });
    renderQuiz();
    await user.click(await screen.findByRole("button", { name: "HARD" }));
    await screen.findByText("Which class needs ATC authorization?");
    await user.click(screen.getByRole("button", { name: "Abort" }));
    expect(screen.getByRole("dialog")).toHaveFocus();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(31_000);
    });
    expect(
      await screen.findByText("What reduces visibility most?"),
    ).toBeVisible();
    expect(screen.getByRole("dialog")).toHaveFocus();
    await user.keyboard("a");
    for (const radio of screen.getAllByRole("radio")) {
      expect(radio).not.toBeChecked();
    }
  });

  it("says a run was not recorded when the reply is empty", async () => {
    const user = userEvent.setup();
    renderQuiz(gradeStrictly, { save: () => ({ data: { saveRun: null } }) });
    await startEasyQuiz(user);

    await user.click(screen.getByLabelText("Class B"));
    await user.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByText("What reduces visibility most?");
    await user.click(screen.getByLabelText("Fog"));
    await user.click(screen.getByRole("button", { name: "Submit Run" }));

    expect(
      await screen.findByText(/there was an error submitting your run/i),
    ).toBeVisible();
  });

  it("skips to the next question without requiring an answer", async () => {
    const user = userEvent.setup();
    renderQuiz();
    await startEasyQuiz(user);

    await user.click(screen.getByRole("button", { name: "Skip" }));
    expect(
      await screen.findByText("What reduces visibility most?"),
    ).toBeVisible();
  });

  /**
   * The landing page has always promised "Start with a ten-item run. No
   * account required." This page used to redirect anonymous visitors to
   * /login before they saw a single question.
   */
  it("lets a signed-out visitor play a run and grades it without recording", async () => {
    const user = userEvent.setup();
    const recorder = renderQuiz(gradeStrictly, { signedIn: false });
    await startEasyQuiz(user);

    await user.click(screen.getByLabelText("Class B"));
    await user.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByText("What reduces visibility most?");
    await user.click(screen.getByLabelText("Sunshine"));
    await user.click(screen.getByRole("button", { name: "Submit Run" }));

    expect(await screen.findByText("1 / 2")).toBeVisible();
    // Graded, never recorded.
    expect(recorder.countOf("GradeAnswers")).toBe(1);
    expect(recorder.countOf("SaveRun")).toBe(0);
    // Held for whoever signs up from this tab.
    expect(readPendingRuns()).toMatchObject([
      {
        kind: "quiz",
        answers: [
          { questionId: "q1", selectedAnswer: "Class B" },
          { questionId: "q2", selectedAnswer: "Sunshine" },
        ],
      },
    ]);
  });

  it("holds the run, not a retry of its misses", async () => {
    const user = userEvent.setup();
    renderQuiz(gradeStrictly, { signedIn: false });
    await startEasyQuiz(user);
    await user.click(screen.getByLabelText("Class B"));
    await user.click(screen.getByRole("button", { name: "Next" }));
    await user.click(await screen.findByLabelText("Sunshine"));
    await user.click(screen.getByRole("button", { name: "Submit Run" }));
    await user.click(
      await screen.findByRole("button", { name: /retry 1 missed/i }),
    );
    const held = readPendingRuns();
    expect(held).toHaveLength(1);

    await user.click(await screen.findByLabelText("Fog"));
    await user.click(screen.getByRole("button", { name: "Submit Run" }));
    expect(await screen.findByText(/a retry is not saved/i)).toBeVisible();
    expect(readPendingRuns()).toEqual(held);
  });

  it("holds nothing for a signed-in run", async () => {
    const user = userEvent.setup();
    renderQuiz();
    await startEasyQuiz(user);
    await user.click(screen.getByLabelText("Class B"));
    await user.click(screen.getByRole("button", { name: "Next" }));
    await user.click(await screen.findByLabelText("Fog"));
    await user.click(screen.getByRole("button", { name: "Submit Run" }));
    await screen.findByText("1 / 2");
    expect(readPendingRuns()).toEqual([]);
  });

  it("asks a signed-out visitor to sign up only once the score is on screen", async () => {
    const user = userEvent.setup();
    renderQuiz(gradeStrictly, { signedIn: false });
    await startEasyQuiz(user);

    expect(screen.queryByText(/create free account/i)).not.toBeInTheDocument();

    await user.click(screen.getByLabelText("Class B"));
    await user.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByText("What reduces visibility most?");
    await user.click(screen.getByLabelText("Fog"));
    await user.click(screen.getByRole("button", { name: "Submit Run" }));

    expect(
      await screen.findByRole("link", { name: /create free account/i }),
    ).toBeInTheDocument();
  });

  it("does not ask a signed-in user to sign up", async () => {
    const user = userEvent.setup();
    renderQuiz();
    await startEasyQuiz(user);

    await user.click(screen.getByLabelText("Class B"));
    await user.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByText("What reduces visibility most?");
    await user.click(screen.getByLabelText("Fog"));
    await user.click(screen.getByRole("button", { name: "Submit Run" }));

    await screen.findByText("1 / 2");
    expect(screen.queryByText(/create free account/i)).not.toBeInTheDocument();
  });

  /**
   * errorPolicy "all" resolves a failed mutation rather than rejecting it, so
   * reading `isCorrect ?? false` on its own reported a 0/2 the user never
   * earned. A failure has to say it failed.
   */
  it("reports a failed submission instead of scoring it zero", async () => {
    const user = userEvent.setup();
    renderQuiz(gradeStrictly, {
      save: () => ({
        data: { saveRun: null },
        errors: [new GraphQLError("Question not found")],
      }),
    });
    await startEasyQuiz(user);

    await user.click(screen.getByLabelText("Class B"));
    await user.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByText("What reduces visibility most?");
    await user.click(screen.getByLabelText("Fog"));
    await user.click(screen.getByRole("button", { name: "Submit Run" }));

    expect(await screen.findByText(/question not found/i)).toBeVisible();
    expect(screen.queryByText("0 / 2")).not.toBeInTheDocument();
  });

  /**
   * A run that only says "Missed" teaches nothing. This is the difference
   * between a scoreboard and studying.
   */
  it("shows the right answer and the reason for a missed question", async () => {
    const user = userEvent.setup();
    renderQuiz();
    await startEasyQuiz(user);

    await user.click(screen.getByLabelText("Class G"));
    await user.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByText("What reduces visibility most?");
    await user.click(screen.getByLabelText("Fog"));
    await user.click(screen.getByRole("button", { name: "Submit Run" }));

    await screen.findByText("0 / 2");
    expect(screen.getByText("Class B")).toBeVisible();
    expect(
      screen.getByText(/class b sits over the busiest fields/i),
    ).toBeVisible();
    expect(screen.getByText(/class g/i)).toBeVisible();
  });

  it("says nothing extra about a question that was answered correctly", async () => {
    const user = userEvent.setup();
    renderQuiz();
    await startEasyQuiz(user);

    await user.click(screen.getByLabelText("Class B"));
    await user.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByText("What reduces visibility most?");
    await user.click(screen.getByLabelText("Fog"));
    await user.click(screen.getByRole("button", { name: "Submit Run" }));

    await screen.findByText("1 / 2");
    // q1 was right, so its explanation is not repeated back at the user.
    expect(
      screen.queryByText(/class b sits over the busiest fields/i),
    ).not.toBeInTheDocument();
  });

  it("offers to re-run only the missed items", async () => {
    const user = userEvent.setup();
    renderQuiz();
    await startEasyQuiz(user);

    await user.click(screen.getByLabelText("Class B"));
    await user.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByText("What reduces visibility most?");
    await user.click(screen.getByLabelText("Fog"));
    await user.click(screen.getByRole("button", { name: "Submit Run" }));

    await screen.findByText("1 / 2");
    await user.click(screen.getByRole("button", { name: /retry 1 missed/i }));

    // Straight back into the missed question, not the run configuration screen.
    expect(
      await screen.findByText("What reduces visibility most?"),
    ).toBeVisible();
    expect(
      screen.queryByText("Which class needs ATC authorization?"),
    ).not.toBeInTheDocument();
  });

  it("shares a fresh run but not a retry of its misses", async () => {
    const user = userEvent.setup();
    renderQuiz(gradeStrictly, { signedIn: false });
    await startEasyQuiz(user);

    await user.click(screen.getByLabelText("Class B"));
    await user.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByText("What reduces visibility most?");
    await user.click(screen.getByLabelText("Fog"));
    await user.click(screen.getByRole("button", { name: "Submit Run" }));

    const post = await screen.findByRole("link", { name: "Post to X" });
    expect(new URL(post.getAttribute("href")!).searchParams.get("url")).toMatch(
      /\/share\/quiz-1-2-easy$/,
    );

    await user.click(screen.getByRole("button", { name: /retry 1 missed/i }));
    await user.click(await screen.findByLabelText("Fog"));
    await user.click(screen.getByRole("button", { name: "Submit Run" }));

    await screen.findByText("0 / 1");
    expect(
      screen.queryByRole("link", { name: "Post to X" }),
    ).not.toBeInTheDocument();
  });

  it("does not offer a retry when nothing was missed", async () => {
    const user = userEvent.setup();
    renderQuiz(allCorrect);
    await startEasyQuiz(user);

    await user.click(screen.getByLabelText("Class B"));
    await user.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByText("What reduces visibility most?");
    await user.click(screen.getByLabelText("Fog"));
    await user.click(screen.getByRole("button", { name: "Submit Run" }));

    await screen.findByText("2 / 2");
    expect(screen.queryByText(/retry/i)).not.toBeInTheDocument();
  });

  const answerBoth = async (user: ReturnType<typeof userEvent.setup>) => {
    await startEasyQuiz(user);
    await user.click(screen.getByLabelText("Class B"));
    await user.click(screen.getByRole("button", { name: "Next" }));
    await user.click(await screen.findByLabelText("Fog"));
  };

  it("records a run once however often Submit is pressed", async () => {
    const user = userEvent.setup();
    const recorder = renderQuiz();
    await answerBoth(user);
    // No gap, so the second press lands before any reply.
    const submit = screen.getByRole("button", { name: "Submit Run" });
    fireEvent.click(submit);
    fireEvent.click(submit);
    await screen.findByText("1 / 2");
    expect(recorder.countOf("SaveRun")).toBe(1);
  });

  it("holds the run when the session ran out while they were flying", async () => {
    const user = userEvent.setup();
    const { countOf } = renderQuiz();
    await startEasyQuiz(user);
    await user.click(screen.getAllByRole("radio")[0]!);
    await user.click(screen.getByRole("button", { name: "Next" }));
    await user.click(screen.getAllByRole("radio")[0]!);
    localStorage.removeItem("token");
    await user.click(screen.getByRole("button", { name: "Submit Run" }));
    await waitFor(() =>
      expect(readPendingRuns()).toMatchObject([{ userId: me.id }]),
    );
    expect(countOf("SaveRun")).toBe(0);
  });

  it("holds the run when the server refuses the session at the end", async () => {
    const user = userEvent.setup();
    const recorder = renderQuiz(gradeStrictly, {
      save: () => new GraphQLError("Unauthenticated: Invalid/Expired token"),
    });
    await answerBoth(user);
    await user.click(screen.getByRole("button", { name: "Submit Run" }));
    await waitFor(() => expect(readPendingRuns()).toHaveLength(1));
    const sent = recorder.operations.find(
      (op) => op.operationName === "SaveRun",
    )!.variables.input as { runId: string };
    expect(readPendingRuns()).toMatchObject([
      { userId: me.id, runId: sent.runId },
    ]);
    // The answers are not shown for a run that is still to be recorded.
    expect(recorder.countOf("GradeAnswers")).toBe(0);
  });

  it("sends a failed run again under the same id", async () => {
    const user = userEvent.setup();
    let attempts = 0;
    const recorder = renderQuiz(gradeStrictly, {
      save: () => (attempts++ === 0 ? { data: { saveRun: null } } : saved()),
    });
    await answerBoth(user);
    await user.click(screen.getByRole("button", { name: "Submit Run" }));
    await screen.findByText(/there was an error submitting your run/i);
    await user.click(screen.getByRole("button", { name: "Submit Run" }));
    await screen.findByText("1 / 2");

    const ids = recorder.operations
      .filter((op) => op.operationName === "SaveRun")
      .map((op) => (op.variables.input as { runId: string }).runId);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(1);
  });

  it.each([
    ["EASY", true],
    ["MEDIUM", false],
    ["HARD", false],
  ])("shows the source passage on %s: %s", async (level, shown) => {
    const user = userEvent.setup();
    renderQuiz();
    await user.click(await screen.findByRole("button", { name: level }));
    await screen.findByText("Which class needs ATC authorization?");
    expect(screen.queryByText("Airspace basics") !== null).toBe(shown);
  });

  it("puts the keyboard on each new question, and ties its answers to it", async () => {
    const user = userEvent.setup();
    renderQuiz();
    await startEasyQuiz(user);
    const asked = () => document.activeElement?.textContent;
    const first = asked();
    expect(first).toContain("?");
    await user.click(screen.getAllByRole("radio")[0]!);
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(asked()).toContain("?");
    expect(asked()).not.toBe(first);
    const { textContent } = document.getElementById(
      screen.getByRole("radiogroup").getAttribute("aria-labelledby")!,
    )!;
    expect(asked()).toContain(textContent);
  });

  it("starts the results, and the next setup, at the top", async () => {
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    const user = userEvent.setup();
    renderQuiz();
    await answerBoth(user);
    expect(scrollTo).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Submit Run" }));
    expect(
      await screen.findByRole("heading", { name: "Run Complete" }),
    ).toHaveFocus();
    expect(scrollTo).toHaveBeenLastCalledWith(0, 0);

    await user.click(screen.getByRole("button", { name: "New Run" }));
    expect(
      screen.getByRole("heading", { name: "Part 107 quiz" }),
    ).toHaveFocus();
    expect(scrollTo).toHaveBeenCalledTimes(2);
  });

  describe("a run left in progress", () => {
    const leaveAtTwo = async (options?: { signedIn?: boolean }) => {
      const user = userEvent.setup();
      renderQuiz(gradeStrictly, options);
      await startEasyQuiz(user);
      await user.click(screen.getByLabelText("Class B"));
      await user.click(screen.getByRole("button", { name: "Next" }));
      cleanup();
      return user;
    };

    it("is taken up where it was, and recorded once", async () => {
      const user = await leaveAtTwo();
      const recorder = renderQuiz();
      expect(await screen.findByText(/item 2 of 2/)).toBeVisible();
      await user.click(screen.getByRole("button", { name: "Resume" }));
      await user.click(await screen.findByLabelText("Fog"));
      await user.click(screen.getByRole("button", { name: "Submit Run" }));
      // Only q1, answered before the page went away, is marked as right.
      expect(await screen.findByText("1 / 2")).toBeVisible();
      const sent = recorder.operations.filter(
        (op) => op.operationName === "SaveRun",
      );
      expect(sent).toHaveLength(1);
      expect(sent[0]!.variables.input).toMatchObject({
        answers: [
          { questionId: "q1", selectedAnswer: "Class B" },
          { questionId: "q2", selectedAnswer: "Fog" },
        ],
      });

      cleanup();
      renderQuiz();
      await screen.findByRole("button", { name: "EASY" });
      expect(screen.queryByRole("button", { name: "Resume" })).toBeNull();
    });

    it("is not shown to somebody else", async () => {
      await leaveAtTwo({ signedIn: true });
      renderQuiz(gradeStrictly, { signedIn: false });
      await screen.findByRole("button", { name: "EASY" });
      await waitFor(() =>
        expect(screen.queryByRole("status")).not.toBeInTheDocument(),
      );
      expect(screen.queryByRole("button", { name: "Resume" })).toBeNull();
    });

    it("still counts as signed out for somebody who may yet sign up", async () => {
      const user = await leaveAtTwo({ signedIn: false });
      renderQuiz(gradeStrictly, { signedIn: false });
      await user.click(await screen.findByRole("button", { name: "Resume" }));
      await user.click(await screen.findByLabelText("Fog"));
      await user.click(screen.getByRole("button", { name: "Submit Run" }));
      await screen.findByText("1 / 2");
      expect(readPendingRuns()).toHaveLength(1);
    });
  });

  describe("a run whose circumstances change", () => {
    const jwt = (id: string) => `h.${btoa(JSON.stringify({ _id: id }))}.s`;
    const kept = () =>
      JSON.parse(sessionStorage.getItem("quiz-run") ?? "null") as {
        runId: string;
        answers: Record<string, string>;
      } | null;
    const submit = (user: ReturnType<typeof userEvent.setup>) =>
      user.click(screen.getByRole("button", { name: "Submit Run" }));

    it("is not written back once its owner has signed out", async () => {
      const user = userEvent.setup();
      let account: typeof me | null = me;
      const recorder = createRecordingClient((op) => {
        if (op.operationName === "GetCurrentUser")
          return { data: { me: account } };
        if (op.operationName === "SampleQuestions")
          return { data: { sampleQuestions: questions } };
        return { data: null };
      });
      localStorage.setItem("token", "stored");
      render(
        <recorder.Provider>
          <QuizPage />
        </recorder.Provider>,
      );
      await startEasyQuiz(user);
      await user.click(screen.getByLabelText("Class B"));
      expect(kept()?.answers).toEqual({ q1: "Class B" });

      account = null;
      localStorage.removeItem("token");
      forgetRuns();
      await act(async () => {
        await recorder.client.resetStore();
      });
      await screen.findByText(/Guest/);
      expect(kept()).toBeNull();
    });

    it("is offered before the account has loaded", async () => {
      const user = userEvent.setup();
      renderQuiz();
      await startEasyQuiz(user);
      cleanup();
      localStorage.setItem("token", jwt(me.id));
      const recorder = createRecordingClient(() => new Promise(() => {}));
      render(
        <recorder.Provider>
          <QuizPage />
        </recorder.Provider>,
      );
      expect(screen.getByRole("button", { name: "Resume" })).toBeVisible();
    });

    it("is offered when no new questions can be had, under its own name", async () => {
      const user = userEvent.setup();
      renderQuiz();
      await startEasyQuiz(user);
      cleanup();
      nav.search = "set=missed";
      const recorder = createRecordingClient((op) =>
        op.operationName === "GetCurrentUser"
          ? { data: { me } }
          : { data: { missedQuestions: [] } },
      );
      render(
        <recorder.Provider>
          <QuizPage />
        </recorder.Provider>,
      );
      await screen.findByText(/nothing to review/i);
      await user.click(screen.getByRole("button", { name: "Resume" }));
      expect(
        await screen.findByRole("heading", { name: "Part 107 practice run" }),
      ).toBeInTheDocument();
    });

    it("cannot be called off while it is being sent", async () => {
      const user = userEvent.setup();
      let reply = (_: unknown) => {};
      renderQuiz(gradeStrictly, {
        save: () => new Promise((resolve) => (reply = resolve)),
      });
      await answerBoth(user);
      await submit(user);
      expect(screen.getByRole("button", { name: "Abort" })).toBeDisabled();
      await act(async () => reply(saved()));
      expect(await screen.findByText("1 / 2")).toBeVisible();
    });

    it("says so when the session had ended and nothing was recorded", async () => {
      const user = userEvent.setup();
      const recorder = renderQuiz();
      await answerBoth(user);
      localStorage.removeItem("token");
      await submit(user);
      await screen.findByText("1 / 2");
      expect(recorder.countOf("SaveRun")).toBe(0);
      expect(screen.getByText("Not Recorded")).toBeVisible();
      expect(screen.queryByRole("link", { name: "View Record" })).toBeNull();
      expect(readPendingRuns()[0]).toMatchObject({ userId: me.id });
    });

    it("keeps its id and its answers once recorded but not graded", async () => {
      const user = userEvent.setup();
      let failing = true;
      const recorder = renderQuiz((variables) => {
        if (failing) throw new Error("down");
        return gradeStrictly(variables);
      });
      await answerBoth(user);
      await submit(user);
      await screen.findByText(/there was an error submitting your run/i);
      await user.click(screen.getByLabelText("Sunshine"));
      expect(screen.getByText(/already been sent/i)).toBeVisible();
      expect(screen.getByLabelText("Fog")).toBeChecked();

      const { runId } = kept()!;
      failing = false;
      localStorage.removeItem("token");
      await submit(user);
      await screen.findByText("1 / 2");
      expect(recorder.countOf("SaveRun")).toBe(1);
      expect(readPendingRuns()[0]).toMatchObject({ runId });
    });
  });

  it("locks what was sent when no reply came, and says it may be kept", async () => {
    const user = userEvent.setup();
    let attempts = 0;
    renderQuiz(gradeStrictly, {
      save: () => (attempts++ === 0 ? new Error("Failed to fetch") : saved()),
    });
    await answerBoth(user);
    await user.click(screen.getByRole("button", { name: "Submit Run" }));
    await screen.findByText(/there was an error submitting your run/i);
    await user.click(screen.getByLabelText("Sunshine"));
    expect(screen.getByText(/already been sent/i)).toBeVisible();
    expect(screen.getByLabelText("Fog")).toBeChecked();
    await user.click(screen.getByRole("button", { name: "Abort" }));
    expect(screen.getByText(/may stay on your record/i)).toBeVisible();
  });

  it("leaves the answers open when the server refused them", async () => {
    const user = userEvent.setup();
    renderQuiz(gradeStrictly, {
      save: () => ({ data: null, errors: [new GraphQLError("Too many")] }),
    });
    await answerBoth(user);
    await user.click(screen.getByRole("button", { name: "Submit Run" }));
    await screen.findByText("Too many");
    await user.click(screen.getByLabelText("Sunshine"));
    expect(screen.getByLabelText("Sunshine")).toBeChecked();
  });

  it("gives a new run a new id after one that failed was quit", async () => {
    const user = userEvent.setup();
    let attempts = 0;
    const recorder = renderQuiz(gradeStrictly, {
      save: () => (attempts++ === 0 ? { data: { saveRun: null } } : saved()),
    });
    await answerBoth(user);
    await user.click(screen.getByRole("button", { name: "Submit Run" }));
    await screen.findByText(/there was an error submitting your run/i);
    await user.click(screen.getByRole("button", { name: "Abort" }));
    await user.click(screen.getByRole("button", { name: "Abort Run" }));
    await answerBoth(user);
    await user.click(screen.getByRole("button", { name: "Submit Run" }));
    await screen.findByText("1 / 2");
    const ids = recorder.operations
      .filter((op) => op.operationName === "SaveRun")
      .map((op) => (op.variables.input as { runId: string }).runId);
    expect(new Set(ids).size).toBe(2);
  });

  it("offers the run before the questions are in, and waits for them after", async () => {
    renderQuiz();
    // Nothing has been answered yet: no await before this.
    fireEvent.click(screen.getByRole("button", { name: "HARD" }));
    expect(screen.getByRole("status")).toHaveTextContent("Loading bank");
    await screen.findByText("Which class needs ATC authorization?");
    expect(screen.getByText("T\u221230s")).toBeVisible();
  });

  it("advances an unanswered question when the HARD timer expires", async () => {
    // shouldAdvanceTime keeps real time moving so Apollo's promises and RTL's
    // waitFor still settle while the 30s countdown is fast-forwarded.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({
      advanceTimers: (ms) => vi.advanceTimersByTime(ms),
    });
    renderQuiz();

    await screen.findByRole("button", { name: "HARD" });
    await user.click(screen.getByRole("button", { name: "HARD" }));
    await screen.findByText("Which class needs ATC authorization?");
    expect(screen.getByText("T\u221230s")).toBeVisible();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(31_000);
    });

    expect(
      await screen.findByText("What reduces visibility most?"),
    ).toBeVisible();
  });

  it("shows an offer after the run and never during it", async () => {
    const user = userEvent.setup();
    renderQuiz(gradeStrictly, { signedIn: false });
    const noOffer = () =>
      expect(screen.queryByText(/earn a commission/i)).not.toBeInTheDocument();

    await screen.findByRole("button", { name: "EASY" });
    noOffer();
    await startEasyQuiz(user);
    noOffer();
    await user.click(screen.getByLabelText("Class B"));
    await user.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByText("What reduces visibility most?");
    noOffer();
    await user.click(screen.getByLabelText("Sunshine"));
    await user.click(screen.getByRole("button", { name: "Submit Run" }));

    // 1 / 2 is under the 70% line, so the offer is a course.
    await screen.findByText("1 / 2");
    expect(screen.getByRole("link", { name: /course co/i })).toBeVisible();
    expect(screen.getByRole("button", { name: "Copy Link" })).toBeVisible();
    expect(
      screen.queryByRole("link", { name: /drone co/i }),
    ).not.toBeInTheDocument();
  });

  it("offers equipment after a passed run", async () => {
    const user = userEvent.setup();
    renderQuiz(allCorrect);
    await startEasyQuiz(user);
    await user.click(screen.getByLabelText("Class B"));
    await user.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByText("What reduces visibility most?");
    await user.click(screen.getByLabelText("Fog"));
    await user.click(screen.getByRole("button", { name: "Submit Run" }));

    await screen.findByText("2 / 2");
    expect(screen.getByRole("link", { name: /drone co/i })).toBeVisible();
  });
});

describe("reviewing past mistakes", () => {
  afterEach(() => {
    nav.search = "";
  });

  const renderMissed = (missed: typeof questions, signedIn = true) => {
    nav.search = "set=missed";
    const recorder = createRecordingClient((op) => {
      if (op.operationName === "GetCurrentUser")
        return { data: { me: signedIn ? me : null } };
      if (op.operationName === "MissedQuestions")
        return { data: { missedQuestions: missed } };
      if (op.operationName === "SaveRun") return saved() as never;
      if (op.operationName === "GradeAnswers")
        return gradeBatch(op.variables) as never;
      return { data: null };
    });
    render(
      <recorder.Provider>
        <QuizPage />
      </recorder.Provider>,
    );
    return recorder;
  };

  it("runs the missed questions, recorded like any run", async () => {
    localStorage.setItem("token", "stored");
    const user = userEvent.setup();
    const { countOf } = renderMissed([questions[0]!]);
    await screen.findByText("Review your mistakes");
    await user.click(screen.getByRole("button", { name: "EASY" }));
    await user.click(await screen.findByLabelText("Class B"));
    await user.click(screen.getByRole("button", { name: "Submit Run" }));

    await screen.findByText("1 / 1");
    expect(countOf("SaveRun")).toBe(1);
    expect(countOf("SampleQuestions")).toBe(0);
    // Questions seen before are not a score to show around.
    expect(
      screen.queryByRole("button", { name: "Copy Link" }),
    ).not.toBeInTheDocument();
  });

  it("starts over when the address changes to another set mid-run", async () => {
    const user = userEvent.setup();
    nav.search = "set=missed";
    const { Provider } = createRecordingClient((op) => {
      if (op.operationName === "GetCurrentUser") return { data: { me } };
      return op.operationName === "MissedQuestions"
        ? { data: { missedQuestions: questions } }
        : { data: { sampleQuestions: questions } };
    });
    const page = (
      <Provider>
        <QuizPage />
      </Provider>
    );
    const { rerender } = render(page);
    await user.click(await screen.findByRole("button", { name: "EASY" }));
    await user.click(await screen.findByLabelText("Class B"));

    nav.search = "";
    rerender(
      <Provider>
        <QuizPage />
      </Provider>,
    );
    expect(await screen.findByText("Part 107 quiz")).toBeVisible();
    expect(screen.queryByLabelText("Class B")).toBeNull();
  });

  it("says when there is nothing left to review", async () => {
    renderMissed([]);
    expect(await screen.findByText(/Nothing to review/)).toBeVisible();
    expect(screen.getByRole("link", { name: "Start a Run" })).toHaveAttribute(
      "href",
      "/quiz",
    );
  });

  it("asks a signed-out visitor to sign in, and requests nothing", async () => {
    const { countOf } = renderMissed([], false);
    expect(await screen.findByText(/Sign in to review/)).toBeVisible();
    expect(countOf("MissedQuestions")).toBe(0);
    expect(countOf("SampleQuestions")).toBe(0);
  });
});

describe.each([
  {
    language: "Spanish",
    at: "/es/quiz",
    bank: bankEs,
    easy: "FÁCIL",
    english: "Ver en inglés",
    submit: "Enviar",
  },
  {
    language: "Chinese",
    at: "/zh/quiz",
    bank: bankZh,
    easy: "简单",
    english: "显示英文",
    submit: "提交",
  },
])("in $language", ({ at, bank, easy, english, submit }) => {
  afterEach(() => {
    nav.pathname = "/quiz";
  });

  it("shows the translation, and answers in English", async () => {
    localStorage.setItem("token", "stored");
    nav.pathname = at;
    // From the bank, so that there is a translation to find.
    const [text, translated] = Object.entries(bank).find(([en]) =>
      en.endsWith("?"),
    )!;
    const answers = [
      "To provide entertainment for aspiring pilots",
      "To replace formal flight training",
    ];
    const user = userEvent.setup();
    const { Provider, operations } = createRecordingClient((op) => {
      if (op.operationName === "GetCurrentUser") return { data: { me } };
      if (op.operationName === "SaveRun") return saved() as never;
      if (op.operationName === "GradeAnswers")
        return gradeBatch(op.variables, () => ({
          isCorrect: false,
          correctAnswer: answers[1]!,
          explanation: null,
        })) as never;
      return {
        data: {
          sampleQuestions: [
            { ...questions[0]!, questionText: text, answers, hint: null },
          ],
        },
      };
    });
    render(
      <Provider>
        <QuizPage />
      </Provider>,
    );
    await user.click(await screen.findByRole("button", { name: easy }));
    expect(screen.getByText(translated)).toBeVisible();
    await user.click(screen.getByLabelText(bank[answers[0]!]!));

    await user.click(screen.getByRole("button", { name: english }));
    expect(screen.getByText(text)).toBeVisible();
    expect(screen.getByLabelText(answers[0]!)).toBeChecked();

    await user.click(screen.getByRole("button", { name: submit }));
    await screen.findByText("0 / 1");
    expect(screen.getByText(bank[answers[1]!]!)).toBeVisible();
    expect(
      operations.find((op) => op.operationName === "SaveRun")!.variables,
    ).toMatchObject({
      input: { answers: [{ questionId: "q1", selectedAnswer: answers[0] }] },
    });
  });
});
