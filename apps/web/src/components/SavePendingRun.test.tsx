import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { GraphQLError } from "graphql";
import { createRecordingClient } from "@/test-utils/apollo";
import { readPendingRuns, storePendingRun } from "@/lib/pending-run";
import { SavePendingRun } from "./SavePendingRun";

let user: { id: string } | null = null;
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user }) }));

const answers = [
  { questionId: "q1", selectedAnswer: "Fog" },
  { questionId: "q2", selectedAnswer: "Class G" },
];
const trail = {
  trailDate: "2026-12-30",
  legsReached: 8,
  completed: true,
  batteryLeft: 60,
  airframeLeft: 80,
  correct: 1,
  total: 2,
};

const saved = (result: Record<string, unknown> = {}) => ({
  data: {
    saveRun: {
      __typename: "SaveRunResult",
      saved: true,
      correct: 1,
      points: 5,
      ...result,
    },
  },
});

const setup = (respond: () => unknown = saved) => {
  const inputs: Record<string, unknown>[] = [];
  const recorder = createRecordingClient((op) => {
    inputs.push(op.variables.input as Record<string, unknown>);
    return respond() as never;
  });
  const tree = () => (
    <recorder.Provider>
      <SavePendingRun />
    </recorder.Provider>
  );
  const view = render(tree());
  return { inputs, recorder, rerender: () => view.rerender(tree()), view };
};

beforeEach(() => {
  sessionStorage.clear();
  user = { id: "1" };
});

describe("SavePendingRun", () => {
  it("waits for an account, then saves the run once", async () => {
    user = null;
    storePendingRun({ kind: "quiz", answers });
    const { inputs, rerender } = setup();
    expect(inputs).toHaveLength(0);

    user = { id: "1" };
    rerender();
    expect(
      await screen.findByText(/1 correct, 5 points added to your record/i),
    ).toBeVisible();
    expect(inputs).toEqual([
      { runId: expect.any(String), answers, trail: null },
    ]);
    expect(readPendingRuns()).toEqual([]);
    expect(screen.getByRole("link", { name: /view record/i })).toHaveAttribute(
      "href",
      "/profile",
    );

    await userEvent.click(
      screen.getByRole("button", { name: /dismiss message/i }),
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("does nothing when no run is waiting", () => {
    const { inputs, view } = setup();
    expect(inputs).toHaveLength(0);
    expect(view.container).toBeEmptyDOMElement();
  });

  it("saves a quiz and a trail together and adds them up", async () => {
    storePendingRun({ kind: "quiz", answers });
    storePendingRun({ kind: "trail", answers, trail });
    const { inputs } = setup();

    expect(await screen.findByText(/2 correct, 10 points/i)).toBeVisible();
    expect(inputs.map((input) => input.trail)).toEqual([null, trail]);
  });

  it("says so when the day's trail was already on the record", async () => {
    storePendingRun({ kind: "trail", answers, trail });
    setup(() => saved({ saved: false, correct: 0, points: 0 }));

    expect(await screen.findByText(/already on your record/i)).toBeVisible();
    expect(readPendingRuns()).toEqual([]);
  });

  it("keeps a run it could not save, and sends the same id again", async () => {
    storePendingRun({ kind: "quiz", answers });
    let online = false;
    const { inputs } = setup(() => (online ? saved() : new Error("offline")));

    const retry = await screen.findByRole("button", { name: /try again/i });
    expect(readPendingRuns()).toHaveLength(1);

    online = true;
    await userEvent.click(retry);
    expect(await screen.findByText(/1 correct, 5 points/i)).toBeVisible();
    expect(inputs[1]!.runId).toBe(inputs[0]!.runId);
  });

  it("does not show one person's result to the next", async () => {
    storePendingRun({ kind: "quiz", answers });
    const { rerender } = setup();
    await screen.findByText(/1 correct, 5 points/i);

    user = null;
    rerender();
    user = { id: "2" };
    rerender();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  /** The quiz page decides who is signed in with a query of its own. */
  it("saves a run stored after somebody is already signed in", async () => {
    const { inputs } = setup();
    act(() => storePendingRun({ kind: "quiz", answers }));

    expect(await screen.findByText(/1 correct, 5 points/i)).toBeVisible();
    expect(inputs).toHaveLength(1);
  });

  it("gives up on a run the server refuses", async () => {
    storePendingRun({ kind: "trail", answers, trail });
    setup(() => ({
      data: null,
      errors: [
        new GraphQLError("That trail is no longer open", {
          extensions: { code: "BAD_USER_INPUT" },
        }),
      ],
    }));

    expect(await screen.findByText(/could not be saved/i)).toBeVisible();
    expect(
      screen.queryByRole("button", { name: /try again/i }),
    ).not.toBeInTheDocument();
    expect(readPendingRuns()).toEqual([]);
  });

  /** Registration signs in and then resets the store straight away. */
  it("survives the store being reset while the save is in flight", async () => {
    storePendingRun({ kind: "quiz", answers });
    const { recorder } = setup();
    await act(() => recorder.client.resetStore());

    expect(await screen.findByText(/1 correct, 5 points/i)).toBeVisible();
    await waitFor(() => expect(readPendingRuns()).toEqual([]));
  });
});
