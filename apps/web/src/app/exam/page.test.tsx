import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { GraphQLError } from "graphql";
import { EXAM_AREAS, EXAM_ITEMS } from "@quiz/graphql";
import { createRecordingClient } from "@/test-utils/apollo";
import {
  clearExam,
  examSnapshot,
  EXAM_MIX,
  parseExam,
  saveExam,
} from "@/lib/exam-session";
import { readPendingRuns } from "@/lib/pending-run";
import ExamPage from "./page";

const auth = vi.hoisted(() => ({
  user: null as { id: string } | null,
  loading: false,
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => auth }));

const questions = ["one", "two", "three"].map((name, i) => ({
  __typename: "ExamQuestion",
  id: `q${i + 1}`,
  questionText: `Question ${name}?`,
  answers: ["wrong", "right"],
  points: 1,
  area: i === 2 ? "Weather" : "Regulations",
  domain: i === 2 ? "Weather sources" : "Night operations",
}));

/** What another tab, or this one, last signed in as. */
const signInAs = (id: string) =>
  localStorage.setItem("token", `h.${btoa(JSON.stringify({ _id: id }))}.s`);

function renderExam({
  user = null as { id: string } | null,
  grade = null as unknown,
  save = {
    data: { saveRun: { saved: true, correct: 1, points: 1 } },
  } as unknown,
  standIns = 0,
} = {}) {
  auth.user = user;
  if (user) signInAs(user.id);
  const recorder = createRecordingClient((op) => {
    if (op.operationName === "PracticeExam")
      return {
        data: {
          practiceExam: {
            __typename: "PracticeExam",
            minutes: 120,
            passPercent: 70,
            standIns,
            questions,
          },
        },
      };
    if (op.operationName === "GradeAnswers")
      return (grade ?? {
        data: {
          gradeAnswers: (
            op.variables.answers as {
              questionId: string;
              selectedAnswer: string;
            }[]
          ).map((a) => ({
            __typename: "GradedAnswer",
            questionId: a.questionId,
            isCorrect: a.selectedAnswer === "right",
            correctAnswer: "right",
            explanation: "Because the rule says so.",
          })),
        },
      }) as never;
    if (op.operationName === "SaveRun") return save as never;
    return { data: null };
  });
  const view = render(
    <recorder.Provider>
      <ExamPage />
    </recorder.Provider>,
  );
  return { ...recorder, ...view };
}

const start = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole("button", { name: "Start Exam" }));
  await screen.findByText("Question one?");
};
const submit = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole("button", { name: "Submit Exam" }));
  await user.click(await screen.findByRole("button", { name: "Submit" }));
};

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  auth.loading = false;
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("the practice exam", () => {
  it("advertises the mix the server draws", () => {
    expect(EXAM_MIX.map((row) => [row.area, row.items])).toEqual(
      EXAM_AREAS.map((area) => [area.name, area.items]),
    );
    expect(EXAM_ITEMS).toBe(60);
  });

  it("is graded with blanks counted as wrong", async () => {
    const user = userEvent.setup();
    renderExam();
    await start(user);
    await user.click(screen.getByRole("radio", { name: /right/ }));
    await user.click(screen.getByRole("button", { name: "Next" }));
    await user.click(screen.getByRole("radio", { name: /right/ }));
    await user.click(screen.getByRole("button", { name: "Submit Exam" }));
    expect(
      screen.getByText(/1 not answered. Each counts as wrong/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Submit" }));

    expect(await screen.findByText("2 / 3")).toBeInTheDocument();
    expect(screen.getByText("Below the pass mark")).toBeInTheDocument();
    expect(screen.getByText("Skipped")).toBeInTheDocument();
    expect(screen.getByText("2 / 2")).toBeInTheDocument();
    expect(screen.getByText("0 / 1")).toBeInTheDocument();
  });

  it("moves on with Enter, but never hands itself in", async () => {
    const user = userEvent.setup();
    const { countOf } = renderExam();
    await start(user);
    // Still answering after the mouse went to a button under the question.
    await user.click(screen.getByRole("button", { name: /^Flag/ }));
    await user.keyboard("b");
    expect(screen.getByRole("radio", { name: /right/ })).toBeChecked();
    await user.keyboard("{Enter}");
    await user.keyboard("{Enter}");
    expect(screen.getByText("Question three?")).toBeInTheDocument();
    await user.keyboard("b{Enter}");
    expect(screen.getByText("Question three?")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(countOf("GradeAnswers")).toBe(0);
  });

  it("passes at the mark", async () => {
    const user = userEvent.setup();
    renderExam();
    await start(user);
    for (let i = 1; i <= 3; i += 1) {
      await user.click(
        screen.getByRole("button", { name: new RegExp(`^Question ${i},`) }),
      );
      await user.click(screen.getByRole("radio", { name: /right/ }));
    }
    await submit(user);
    expect(
      await screen.findByText("You passed this practice exam"),
    ).toBeInTheDocument();
  });

  it("flags a question and says so in the grid", async () => {
    const user = userEvent.setup();
    renderExam();
    await start(user);
    await user.click(screen.getByRole("button", { name: "Flag" }));
    expect(
      screen.getByRole("button", {
        name: "Question 1, not answered, flagged",
      }),
    ).toHaveAttribute("aria-current", "step");
    await user.click(screen.getByRole("button", { name: "Remove Flag" }));
    expect(
      screen.getByRole("button", { name: "Question 1, not answered" }),
    ).toBeInTheDocument();
  });

  it("is still there after a refresh, with the clock run on", async () => {
    const user = userEvent.setup();
    const first = renderExam();
    await start(user);
    await user.click(screen.getByRole("radio", { name: /right/ }));
    first.unmount();

    const exam = parseExam(examSnapshot())!;
    saveExam({ ...exam, startedAt: Date.now() - 60 * 60_000 });
    renderExam();
    expect(screen.getByRole("radio", { name: /right/ })).toBeChecked();
    expect(screen.getByRole("timer").textContent).toMatch(/^(1:00:00|0:59:5)/);
  });

  it("hands itself in when time runs out", async () => {
    const user = userEvent.setup();
    const first = renderExam();
    await start(user);
    await user.click(screen.getByRole("radio", { name: /right/ }));
    first.unmount();

    const exam = parseExam(examSnapshot())!;
    saveExam({ ...exam, startedAt: Date.now() - 121 * 60_000 });
    const { operations } = renderExam();
    expect(await screen.findByText(/Time ran out/)).toBeInTheDocument();
    expect(screen.getByText("1 / 3")).toBeInTheDocument();
    expect(
      operations.filter((op) => op.operationName === "GradeAnswers"),
    ).toHaveLength(1);
  });

  it("keeps the answers when grading fails, and does not try forever", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const user = userEvent.setup();
    const { operations } = renderExam({
      grade: { data: null, errors: [new GraphQLError("Down for a moment")] },
    });
    await start(user);
    await user.click(screen.getByRole("radio", { name: /right/ }));
    await submit(user);
    expect(await screen.findByText(/Down for a moment/)).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /right/ })).toBeChecked();
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(
      operations.filter((op) => op.operationName === "GradeAnswers"),
    ).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Submit Exam" })).toBeEnabled();
  });

  it("holds a signed-out exam for whoever signs in", async () => {
    const user = userEvent.setup();
    const { operations } = renderExam();
    await start(user);
    await user.click(screen.getByRole("radio", { name: /right/ }));
    await submit(user);
    expect(await screen.findByText("Not Recorded")).toBeInTheDocument();
    expect(readPendingRuns()[0]?.answers).toEqual([
      { questionId: "q1", selectedAnswer: "right" },
    ]);
    expect(operations.some((op) => op.operationName === "SaveRun")).toBe(false);
  });

  it("records a signed-in exam once", async () => {
    const user = userEvent.setup();
    const { operations } = renderExam({ user: { id: "u1" } });
    await start(user);
    const { runId } = parseExam(examSnapshot())!;
    await user.click(screen.getByRole("radio", { name: /right/ }));
    await submit(user);
    expect(await screen.findByText("ON RECORD")).toBeInTheDocument();
    const saves = operations.filter((op) => op.operationName === "SaveRun");
    expect(saves).toHaveLength(1);
    expect(saves[0]!.variables.input).toMatchObject({ runId, trail: null });
    expect(readPendingRuns()).toEqual([]);
    expect(screen.queryByText("Not Recorded")).not.toBeInTheDocument();
  });

  it("offers to save again, as the same exam, when saving fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const user = userEvent.setup();
    const { operations } = renderExam({
      user: { id: "u1" },
      save: { data: null, errors: [new GraphQLError("no")] },
    });
    await start(user);
    await user.click(screen.getByRole("radio", { name: /right/ }));
    await submit(user);
    await screen.findByText(/not on your record yet/);
    await user.click(screen.getByRole("button", { name: "Try Again" }));
    const ids = operations
      .filter((op) => op.operationName === "SaveRun")
      .map((op) => (op.variables.input as { runId: string }).runId);
    expect(ids).toHaveLength(2);
    expect(ids[0]).toBe(ids[1]);
  });

  it("explains a question left blank", async () => {
    const user = userEvent.setup();
    renderExam();
    await start(user);
    await submit(user);
    expect(await screen.findByText("0 / 3")).toBeInTheDocument();
    expect(screen.getAllByText("Skipped")).toHaveLength(3);
    expect(screen.getAllByText("Because the rule says so.")).toHaveLength(3);
    // Nothing was answered, so there is nothing to record.
    expect(readPendingRuns()).toEqual([]);
  });

  it("keeps a result that could not be saved, and saves it on return", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const user = userEvent.setup();
    const first = renderExam({
      user: { id: "u1" },
      save: {
        data: null,
        errors: [new GraphQLError("Unauthenticated: Invalid/Expired token")],
      },
    });
    await start(user);
    const { runId } = parseExam(examSnapshot())!;
    await user.click(screen.getByRole("radio", { name: /right/ }));
    await submit(user);
    await screen.findByText(/not on your record yet/);
    first.unmount();

    // Signed out by the dead token: still there, and handed to nobody.
    localStorage.clear();
    const away = renderExam();
    expect(screen.getByText("1 / 3")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in again" })).toBeVisible();
    expect(readPendingRuns()).toEqual([]);
    away.unmount();

    const { operations } = renderExam({ user: { id: "u1" } });
    expect(await screen.findByText("ON RECORD")).toBeInTheDocument();
    const saves = operations.filter((op) => op.operationName === "SaveRun");
    expect(saves).toHaveLength(1);
    expect(saves[0]!.variables.input).toMatchObject({ runId });
  });

  it("is not saved again when the page is opened again", async () => {
    const user = userEvent.setup();
    const first = renderExam({ user: { id: "u1" } });
    await start(user);
    await user.click(screen.getByRole("radio", { name: /right/ }));
    await submit(user);
    await screen.findByText("ON RECORD");
    first.unmount();
    const { operations } = renderExam({ user: { id: "u1" } });
    expect(screen.getByText("ON RECORD")).toBeInTheDocument();
    expect(operations.some((op) => op.operationName === "SaveRun")).toBe(false);
  });

  it("is thrown away rather than shown to another account", async () => {
    const user = userEvent.setup();
    const first = renderExam({ user: { id: "u1" } });
    await start(user);
    first.unmount();
    renderExam({ user: { id: "u2" } });
    expect(screen.getByRole("button", { name: "Start Exam" })).toBeVisible();
    expect(examSnapshot()).toBeNull();
  });

  it("is not credited to an account another tab signed in", async () => {
    const user = userEvent.setup();
    const { operations } = renderExam({ user: { id: "u1" } });
    await start(user);
    await user.click(screen.getByRole("radio", { name: /right/ }));
    signInAs("u2");
    await submit(user);
    expect(await screen.findByText(/a different account/)).toBeInTheDocument();
    expect(operations.some((op) => op.operationName === "SaveRun")).toBe(false);
  });

  it("does not come back when signing out during grading", async () => {
    const user = userEvent.setup();
    renderExam({ user: { id: "u1" } });
    await start(user);
    await user.click(screen.getByRole("radio", { name: /right/ }));
    await user.click(screen.getByRole("button", { name: "Submit Exam" }));
    const button = await screen.findByRole("button", { name: "Submit" });
    act(() => {
      button.click();
      auth.user = null;
      clearExam();
    });
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(examSnapshot()).toBeNull();
    expect(readPendingRuns()).toEqual([]);
    expect(screen.getByRole("button", { name: "Start Exam" })).toBeVisible();
  });

  it("is graded once when time runs out during a submission", async () => {
    const user = userEvent.setup();
    const { operations } = renderExam();
    await start(user);
    await user.click(screen.getByRole("button", { name: "Submit Exam" }));
    const button = await screen.findByRole("button", { name: "Submit" });
    const exam = parseExam(examSnapshot())!;
    act(() => {
      button.click();
      saveExam({ ...exam, startedAt: Date.now() - 121 * 60_000 });
    });
    await screen.findByText("0 / 3");
    expect(
      operations.filter((op) => op.operationName === "GradeAnswers"),
    ).toHaveLength(1);
    expect(screen.queryByText(/Time ran out/)).not.toBeInTheDocument();
  });

  it("waits to know who is signed in before handing itself in", async () => {
    const user = userEvent.setup();
    const first = renderExam({ user: { id: "u1" } });
    await start(user);
    first.unmount();
    const exam = parseExam(examSnapshot())!;
    saveExam({ ...exam, startedAt: Date.now() - 121 * 60_000 });
    auth.loading = true;
    const { operations } = renderExam();
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(operations).toEqual([]);
  });

  it("throws an abandoned exam away", async () => {
    const user = userEvent.setup();
    renderExam();
    await start(user);
    await user.click(screen.getByRole("button", { name: "Abandon" }));
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Abandon",
      }),
    );
    expect(screen.getByRole("button", { name: "Start Exam" })).toBeVisible();
    expect(examSnapshot()).toBeNull();
  });

  it("says when the mix is not the published one", async () => {
    const user = userEvent.setup();
    renderExam({ standIns: 4 });
    await start(user);
    expect(screen.getByText(/so 4 here/)).toBeInTheDocument();
  });
});
