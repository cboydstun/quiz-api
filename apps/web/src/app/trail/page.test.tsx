import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRecordingClient } from "@/test-utils/apollo";
import { setPathname, setReducedMotion } from "../../../vitest.setup";
import { readPendingRuns, storePendingRun } from "@/lib/pending-run";
import TrailPage from "./page";
import { TRAIL_RULES } from "./engine";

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

const TRAIL_DATE = "2026-08-17";

const MISSION = [
  "County wants the bluff line before the winter storms.",
  "Eight waypoints down the coast road, one battery cart.",
];

/** Two legs of one question each: short enough to fly to the end in a test. */
const legs = [
  {
    __typename: "TrailLeg",
    index: 1,
    domain: "Weather sources",
    terrain: "ICING LAYER",
    hazard: true,
    dispatch: ["Ceiling coming down.", "Airframe picking up rime."],
    questions: [
      {
        __typename: "RunQuestion",
        id: "q1",
        prompt: "A front is moving in.",
        questionText: "What reduces visibility most?",
        answers: ["Fog", "Sunshine"],
        hint: "Ground level cloud",
        points: 5,
      },
    ],
  },
  {
    __typename: "TrailLeg",
    index: 2,
    domain: "Airspace classification",
    terrain: "THE SHELF",
    hazard: false,
    dispatch: ["Class B shelf steps down over the next ridge."],
    questions: [
      {
        __typename: "RunQuestion",
        id: "q2",
        prompt: "Approaching a Class B shelf.",
        questionText: "Which class needs ATC authorization?",
        answers: ["Class B", "Class G"],
        hint: "Think controlled",
        points: 5,
      },
    ],
  },
];

const ANSWER_KEY: Record<string, { correct: string; explanation: string }> = {
  q1: { correct: "Fog", explanation: "Fog is cloud at the surface." },
  q2: {
    correct: "Class B",
    explanation: "Class B sits over the busiest fields.",
  },
};

const graded = (questionId: string, selectedAnswer: string) => {
  const key = ANSWER_KEY[questionId];
  return {
    isCorrect: key?.correct === selectedAnswer,
    correctAnswer: key?.correct ?? "",
    explanation: key?.explanation ?? null,
  };
};

interface Options {
  signedIn?: boolean;
  myTrailRun?: Record<string, unknown> | null;
  /** Makes RecordTrailRun fail, for the could-not-be-filed notice. */
  recordFails?: boolean;
}

const renderTrail = ({
  signedIn = true,
  myTrailRun = null,
  recordFails = false,
}: Options = {}) => {
  const recorder = createRecordingClient((op) => {
    if (op.operationName === "GetCurrentUser")
      return { data: { me: signedIn ? me : null } };
    if (op.operationName === "DailyTrail")
      return {
        data: {
          dailyTrail: {
            __typename: "DailyTrail",
            date: TRAIL_DATE,
            mission: MISSION,
            legs,
          },
        },
      };
    if (op.operationName === "MyTrailRun") return { data: { myTrailRun } };
    if (op.operationName === "SubmitAnswer")
      return {
        data: {
          submitAnswer: {
            __typename: "SubmitAnswerResponse",
            success: true,
            ...graded(
              op.variables.questionId as string,
              op.variables.selectedAnswer as string,
            ),
          },
        },
      };
    if (op.operationName === "GradeAnswers") {
      const answers = op.variables.answers as {
        questionId: string;
        selectedAnswer: string;
      }[];
      return {
        data: {
          gradeAnswers: answers.map((answer) => ({
            __typename: "GradedAnswer",
            questionId: answer.questionId,
            ...graded(answer.questionId, answer.selectedAnswer),
          })),
        },
      };
    }
    if (op.operationName === "RecordTrailRun") {
      if (recordFails) return new Error("filing office unreachable");
      return {
        data: {
          recordTrailRun: {
            __typename: "TrailRun",
            ...(op.variables.input as Record<string, unknown>),
          },
        },
      };
    }
    return { data: null };
  });

  render(
    <recorder.Provider>
      <TrailPage />
    </recorder.Provider>,
  );
  return recorder;
};

type User = ReturnType<typeof userEvent.setup>;

/** Dismisses a crossing beat and puts the operator on the leg's first question. */
const cross = async (user: User) => {
  await user.click(await screen.findByRole("button", { name: "Fly the leg" }));
};

/** Launch, then through the leg-one crossing to the first question. */
const launch = async (user: User) => {
  await screen.findByRole("button", { name: "Launch" });
  await user.click(screen.getByRole("button", { name: "Launch" }));
  await cross(user);
  await screen.findByText("What reduces visibility most?");
};

/** Picks an answer, commits it, and clears the verdict screen. */
const answer = async (user: User, choice: string) => {
  await user.click(screen.getByRole("radio", { name: new RegExp(choice) }));
  await user.click(screen.getByRole("button", { name: "Commit" }));
  await user.click(await screen.findByRole("button", { name: "Continue" }));
};

/** Flies both legs to the end and clears the ending beat. */
const flyToTheEnd = async (user: User, second = "Class B") => {
  await launch(user);
  await answer(user, "Fog");
  await cross(user);
  await answer(user, second);
  await user.click(await screen.findByRole("button", { name: "Debrief" }));
};

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  // These tests are about the flow, not the reveal. Reduced motion makes every
  // transmission render whole on first paint; Teletype.test.tsx owns the typing
  // itself.
  setReducedMotion(true);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("TrailPage", () => {
  it("briefs the route before launch, hazards marked", async () => {
    renderTrail();

    expect(await screen.findByText("ICING LAYER")).toBeInTheDocument();
    expect(screen.getByText("THE SHELF")).toBeInTheDocument();
    expect(screen.getByText("Hazard")).toBeInTheDocument();
  });

  // The job is what makes eight knowledge areas read as a day's work rather
  // than a list of categories.
  it("briefs the day's job before launch", async () => {
    renderTrail();

    for (const line of MISSION) {
      expect(await screen.findByText(new RegExp(line))).toBeInTheDocument();
    }
  });

  it("puts a crossing between launch and the first question", async () => {
    const user = userEvent.setup();
    renderTrail();

    await user.click(await screen.findByRole("button", { name: "Launch" }));

    expect(await screen.findByText(/Ceiling coming down/)).toBeInTheDocument();
    // The question is behind the crossing, not beside it.
    expect(
      screen.queryByText("What reduces visibility most?"),
    ).not.toBeInTheDocument();

    await cross(user);
    expect(
      await screen.findByText("What reduces visibility most?"),
    ).toBeInTheDocument();
  });

  // Position was previously something you had to remember between screens.
  it("keeps the route strip visible while flying", async () => {
    const user = userEvent.setup();
    renderTrail();
    await launch(user);

    expect(
      screen.getByRole("group", { name: "Leg 1 of 2" }),
    ).toBeInTheDocument();

    await answer(user, "Fog");
    await cross(user);

    expect(
      screen.getByRole("group", { name: "Leg 2 of 2" }),
    ).toBeInTheDocument();
  });

  it("draws the ground for the leg being crossed", async () => {
    const user = userEvent.setup();
    renderTrail();
    await user.click(await screen.findByRole("button", { name: "Launch" }));

    expect(
      await screen.findByRole("img", { name: /ICING LAYER/ }),
    ).toBeInTheDocument();
  });

  it("names the terrain being entered on each crossing", async () => {
    const user = userEvent.setup();
    renderTrail();
    await launch(user);
    await answer(user, "Fog");

    expect(
      await screen.findByText(/Class B shelf steps down/),
    ).toBeInTheDocument();
  });

  it("opens with a full airframe and one leg's transit already spent", async () => {
    const user = userEvent.setup();
    renderTrail();
    await launch(user);

    expect(screen.getByRole("meter", { name: "Battery" })).toHaveAttribute(
      "aria-valuenow",
      String(TRAIL_RULES.START_BATTERY - TRAIL_RULES.TRANSIT_COST),
    );
    expect(screen.getByRole("meter", { name: "Airframe" })).toHaveAttribute(
      "aria-valuenow",
      String(TRAIL_RULES.START_AIRFRAME),
    );
  });

  // The trail's whole difference from /quiz: damage lands before the next
  // question is drawn, not in a batch at the end.
  it("charges a miss over a hazard leg to both battery and airframe", async () => {
    const user = userEvent.setup();
    renderTrail();
    await launch(user);

    await user.click(screen.getByRole("radio", { name: /Sunshine/ }));
    await user.click(screen.getByRole("button", { name: "Commit" }));

    expect(await screen.findByText("Missed")).toBeInTheDocument();

    // Settled values only. That the meters *start* at the pre-damage reading
    // and drain from there is AnimatedMeter's job and is asserted in its own
    // test, synchronously, where no frame can have fired yet. Asserting the
    // transient here raced the requestAnimationFrame and passed or failed on
    // machine speed.
    //
    // These legs hold one question each, so the miss also ends the leg: the
    // settled reading carries the crossing into leg two as well as the miss.
    await waitFor(() => {
      expect(screen.getByRole("meter", { name: "Battery" })).toHaveAttribute(
        "aria-valuenow",
        String(
          TRAIL_RULES.START_BATTERY -
            TRAIL_RULES.TRANSIT_COST * 2 -
            TRAIL_RULES.MISS_COST,
        ),
      );
      expect(screen.getByRole("meter", { name: "Airframe" })).toHaveAttribute(
        "aria-valuenow",
        String(TRAIL_RULES.START_AIRFRAME - TRAIL_RULES.HAZARD_DAMAGE),
      );
    });
  });

  it("explains a miss before moving on", async () => {
    const user = userEvent.setup();
    renderTrail();
    await launch(user);

    await user.click(screen.getByRole("radio", { name: /Sunshine/ }));
    await user.click(screen.getByRole("button", { name: "Commit" }));

    expect(
      await screen.findByText("Fog is cloud at the surface."),
    ).toBeInTheDocument();
  });

  it("crosses to the next leg once its questions are answered", async () => {
    const user = userEvent.setup();
    renderTrail();
    await launch(user);
    await answer(user, "Fog");
    await cross(user);

    expect(
      await screen.findByText("Which class needs ATC authorization?"),
    ).toBeInTheDocument();
    expect(screen.getByRole("meter", { name: "Battery" })).toHaveAttribute(
      "aria-valuenow",
      String(TRAIL_RULES.START_BATTERY - TRAIL_RULES.TRANSIT_COST * 2),
    );
  });

  it("debriefs on arrival with every question reviewed", async () => {
    const user = userEvent.setup();
    renderTrail();
    await flyToTheEnd(user, "Class G");

    expect(await screen.findByText("Arrived")).toBeInTheDocument();
    expect(
      screen.getByText("Class B sits over the busiest fields."),
    ).toBeInTheDocument();
  });

  // The ending is the one place the fiction gets to land the outcome, so the
  // debrief can stay a scoreboard.
  it("plays an ending beat before the numbers", async () => {
    const user = userEvent.setup();
    renderTrail();
    await launch(user);
    await answer(user, "Fog");
    await cross(user);
    await answer(user, "Class B");

    expect(
      await screen.findByText(/The client gets the shots/),
    ).toBeInTheDocument();
    // The debrief's review list is still behind it.
    expect(screen.queryByText("Reached")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Debrief" }));
    expect(await screen.findByText("Reached")).toBeInTheDocument();
  });

  it("holds its offer until the debrief", async () => {
    const user = userEvent.setup();
    renderTrail();
    const offer = () => screen.queryByText(/earn a commission/i);

    await launch(user);
    expect(offer()).not.toBeInTheDocument();
    await answer(user, "Fog");
    await cross(user);
    await answer(user, "Class B");
    expect(offer()).not.toBeInTheDocument();

    await user.click(await screen.findByRole("button", { name: "Debrief" }));
    // The run arrived, so the offer is equipment rather than a course.
    expect(
      await screen.findByRole("link", { name: /drone co/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy Link" })).toBeVisible();
  });

  it.each([true, false])(
    "carries on after a refresh, signed in: %s",
    async (signedIn) => {
      const user = userEvent.setup();
      renderTrail({ signedIn });
      await launch(user);
      await answer(user, "Sunshine");
      cleanup();

      renderTrail({ signedIn });
      await cross(user);
      // Leg two, with the miss still paid for.
      expect(
        await screen.findByText("Which class needs ATC authorization?"),
      ).toBeInTheDocument();
      expect(screen.getByRole("meter", { name: "Airframe" })).toHaveAttribute(
        "aria-valuenow",
        String(TRAIL_RULES.START_AIRFRAME - TRAIL_RULES.HAZARD_DAMAGE),
      );
      await answer(user, "Class B");
      await user.click(await screen.findByRole("button", { name: "Debrief" }));
      expect(screen.getByText("What reduces visibility most?")).toBeVisible();
      expect(readPendingRuns()).toHaveLength(signedIn ? 0 : 1);

      // The day is over, so there is nothing left to carry on.
      expect(sessionStorage.getItem("trail-run")).toBeNull();
    },
  );

  it("files a finished run again when the first try failed", async () => {
    const user = userEvent.setup();
    renderTrail({ recordFails: true });
    await flyToTheEnd(user);
    await screen.findByText("Arrived");
    cleanup();

    const recorder = renderTrail();
    await screen.findByText("Arrived");
    await waitFor(() => expect(recorder.countOf("RecordTrailRun")).toBe(1));
    expect(recorder.countOf("SubmitAnswer")).toBe(0);
  });

  it("does not give one person's run to the next", async () => {
    const user = userEvent.setup();
    renderTrail({ signedIn: true });
    await launch(user);
    await answer(user, "Fog");
    cleanup();
    renderTrail({ signedIn: false });
    expect(
      await screen.findByRole("button", { name: "Launch" }),
    ).toBeInTheDocument();
  });

  it("keeps every answer of a run they sign in halfway through", async () => {
    const user = userEvent.setup();
    renderTrail({ signedIn: false });
    await launch(user);
    await answer(user, "Fog");
    cleanup();

    const recorder = renderTrail({ signedIn: true });
    await cross(user);
    await answer(user, "Class B");
    await waitFor(() =>
      expect(readPendingRuns()).toMatchObject([
        {
          userId: me.id,
          answers: [{ questionId: "q1" }, { questionId: "q2" }],
          trail: { correct: 2, total: 2 },
        },
      ]),
    );
    // Sent together by SavePendingRun, so none of it is recorded twice.
    expect(recorder.countOf("SubmitAnswer")).toBe(0);
    expect(recorder.countOf("RecordTrailRun")).toBe(0);
  });

  it("records a signed-in run so the day is spent", async () => {
    const user = userEvent.setup();
    const recorder = renderTrail();
    await flyToTheEnd(user);

    await screen.findByText("Arrived");
    const recorded = recorder.operations.find(
      (op) => op.operationName === "RecordTrailRun",
    );
    expect(recorded?.variables.input).toMatchObject({
      trailDate: TRAIL_DATE,
      legsReached: 2,
      completed: true,
      correct: 2,
      total: 2,
    });
  });

  // The wall belongs at the end of the run, not at the door: a visitor who
  // just flew the trail has something worth keeping.
  it("lets a signed-out visitor fly, then asks for an account", async () => {
    const user = userEvent.setup();
    const recorder = renderTrail({ signedIn: false });
    await flyToTheEnd(user);

    expect(
      await screen.findByRole("link", { name: "Create Free Account" }),
    ).toBeInTheDocument();
    expect(recorder.countOf("RecordTrailRun")).toBe(0);
    expect(recorder.countOf("SubmitAnswer")).toBe(0);
    expect(recorder.countOf("GradeAnswers")).toBe(2);
  });

  it("keeps a signed-out run out of the record entirely", async () => {
    const user = userEvent.setup();
    renderTrail({ signedIn: false });
    await flyToTheEnd(user);

    await screen.findByRole("link", { name: "Create Free Account" });
    expect(
      window.localStorage.getItem(`trail:flown:${TRAIL_DATE}`),
    ).not.toBeNull();
  });

  it("holds a signed-out run for whoever signs up, and only that", async () => {
    const user = userEvent.setup();
    renderTrail({ signedIn: false });
    await flyToTheEnd(user, "Class G");
    await screen.findByRole("link", { name: "Create Free Account" });

    expect(readPendingRuns()).toMatchObject([
      {
        kind: "trail",
        answers: [
          { questionId: "q1", selectedAnswer: "Fog" },
          { questionId: "q2", selectedAnswer: "Class G" },
        ],
        trail: { trailDate: TRAIL_DATE, correct: 1, total: 2 },
      },
    ]);

    cleanup();
    window.sessionStorage.clear();
    renderTrail();
    await flyToTheEnd(user);
    expect(readPendingRuns()).toEqual([]);
  });

  it("refuses a second attempt once the day is flown", async () => {
    renderTrail({
      myTrailRun: {
        __typename: "TrailRun",
        trailDate: TRAIL_DATE,
        legsReached: 1,
        completed: false,
        batteryLeft: 0,
        airframeLeft: 50,
        correct: 1,
        total: 3,
      },
    });

    expect(await screen.findByText("Trail Flown")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Launch" }),
    ).not.toBeInTheDocument();
  });

  /** Saved or not yet, a run flown before signing in has spent the day. */
  it("refuses a second attempt while a run from before sign-in is unsaved", async () => {
    storePendingRun({
      kind: "trail",
      answers: [],
      trail: {
        trailDate: TRAIL_DATE,
        legsReached: 2,
        completed: true,
        batteryLeft: 40,
        airframeLeft: 100,
        correct: 2,
        total: 2,
      },
    });
    renderTrail();

    expect(await screen.findByText("Trail Flown")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Launch" }),
    ).not.toBeInTheDocument();
  });

  it("refuses a second attempt for a signed-out visitor too", async () => {
    window.localStorage.setItem(
      `trail:flown:${TRAIL_DATE}`,
      JSON.stringify({
        trailDate: TRAIL_DATE,
        legsReached: 2,
        completed: true,
        batteryLeft: 40,
        airframeLeft: 100,
        correct: 2,
        total: 2,
      }),
    );

    renderTrail({ signedIn: false });

    expect(await screen.findByText("Trail Flown")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Launch" }),
    ).not.toBeInTheDocument();
  });

  it("offers the result for sharing, at the debrief and later that day", async () => {
    const sharedUrl = async () => {
      const post = await screen.findByRole("link", { name: "Post to X" });
      return new URL(post.getAttribute("href")!).searchParams.get("url");
    };
    const expected = new RegExp(`/share/trail-${TRAIL_DATE}-2-2-2-2-arrived$`);
    const user = userEvent.setup();

    renderTrail({ signedIn: false });
    await flyToTheEnd(user);
    expect(await sharedUrl()).toMatch(expected);

    // Coming back: the stored result, on the already-flown screen.
    cleanup();
    renderTrail({ signedIn: false });
    await screen.findByText("Trail Flown");
    expect(await sharedUrl()).toMatch(expected);
  });

  it("cannot commit before an answer is chosen", async () => {
    const user = userEvent.setup();
    renderTrail();
    await launch(user);

    expect(screen.getByRole("button", { name: "Commit" })).toBeDisabled();
  });

  it("says there is nothing to fly when no question is classified", async () => {
    const recorder = createRecordingClient((op) => {
      if (op.operationName === "GetCurrentUser") return { data: { me: null } };
      if (op.operationName === "DailyTrail")
        return {
          data: {
            dailyTrail: {
              __typename: "DailyTrail",
              date: TRAIL_DATE,
              legs: [],
            },
          },
        };
      return { data: null };
    });

    render(
      <recorder.Provider>
        <TrailPage />
      </recorder.Provider>,
    );

    expect(await screen.findByText(/nothing to fly/)).toBeInTheDocument();
  });

  // The persistent HUD would otherwise show battery drop 6% unexplained at
  // every leg boundary — transit is charged in the same update as any miss.
  it("marks the transit charge while a dispatch is on screen", async () => {
    const user = userEvent.setup();
    renderTrail();

    await user.click(await screen.findByRole("button", { name: "Launch" }));
    await screen.findByText(/Ceiling coming down/);

    expect(
      screen.getByText(`TRANSIT −${TRAIL_RULES.TRANSIT_COST}%`),
    ).toBeInTheDocument();
  });

  // Out of daylight: the expiry commits nothing rather than fabricating an
  // answer the operator never chose.
  it("grades an expired question as a miss with no answer committed", async () => {
    // The whole flow runs under fake timers, so no findBy* (its waitFor never
    // ticks) — the recorder resolves on microtasks, which one async act
    // flushes.
    // Only the timer families in play: faking the microtask queue too would
    // strand the recorder's responses.
    vi.useFakeTimers({
      toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout"],
    });
    // fireEvent, not userEvent: userEvent's event pipeline parks on faked
    // timers no matter how it is configured, and a plain click is all the
    // flow needs here.
    renderTrail();

    await act(async () => {});
    fireEvent.click(screen.getByRole("button", { name: "Launch" }));
    await act(async () => {});
    fireEvent.click(screen.getByRole("button", { name: "Fly the leg" }));
    screen.getByText("What reduces visibility most?");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(
        (TRAIL_RULES.SECONDS_PER_QUESTION + 1) * 1000,
      );
    });

    expect(
      screen.getByText(/Out of daylight — no answer committed/),
    ).toBeInTheDocument();
  });

  // finish() used to stage this notice on a screen that could never show it:
  // only the question screen rendered notices, and finish only runs when the
  // run is over. The HUD carries it now, so the ending beat can say so.
  it("says so on the ending beat when the run cannot be filed", async () => {
    const user = userEvent.setup();
    renderTrail({ recordFails: true });
    await launch(user);
    await answer(user, "Fog");
    await cross(user);
    await answer(user, "Class B");

    expect(
      await screen.findByText(/The client gets the shots/),
    ).toBeInTheDocument();
    expect(await screen.findByText(/could not be filed/)).toBeInTheDocument();
  });

  it("shows the debrief's outcome readout, not just a score", async () => {
    const user = userEvent.setup();
    renderTrail();
    await flyToTheEnd(user);

    const reached = (await screen.findByText("Reached")).parentElement;
    expect(
      within(reached as HTMLElement).getByText("2 / 2"),
    ).toBeInTheDocument();
  });
});

it("reads in Spanish under /es, and is still answered in English", async () => {
  setPathname("/es/trail");
  const { operations } = renderTrail({ signedIn: false });
  expect(await screen.findByText("CAPA DE HIELO")).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "Despegar" }));
  await userEvent.click(
    await screen.findByRole("button", { name: "Volar el tramo" }),
  );
  await userEvent.click(await screen.findByRole("radio", { name: /Sunshine/ }));
  await userEvent.click(screen.getByRole("button", { name: "Responder" }));
  expect(await screen.findByText("GOLPE")).toBeVisible();
  const sent = operations.find((op) => op.operationName === "GradeAnswers");
  expect(JSON.stringify(sent?.variables)).toContain("Sunshine");
});
