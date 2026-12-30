import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { GraphQLError } from "graphql";
import { createRecordingClient } from "@/test-utils/apollo";
import { routerMock, setPathname } from "../../../vitest.setup";
import FlashCardsPage from "./page";

const OPERATOR = { id: "u1", username: "operator", role: "USER" };
const auth = vi.hoisted(() => ({
  user: null as object | null,
  loading: false,
  error: null as Error | null,
}));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ ...auth, retry: vi.fn() }),
}));

interface Card {
  id: string;
  questionText: string;
  correctAnswer: string;
  domain: string | null;
}

const CARDS: Card[] = [
  {
    id: "1",
    questionText: "Maximum altitude for a small UA?",
    correctAnswer: "400 feet AGL",
    domain: "Regulations",
  },
  {
    id: "2",
    questionText: "Minimum flight visibility?",
    correctAnswer: "3 statute miles",
    domain: "Weather",
  },
  {
    id: "3",
    questionText: "Maximum groundspeed?",
    correctAnswer: "87 knots",
    domain: "Regulations",
  },
];

const toQuestion = (card: Card) => ({
  __typename: "PublishedQuestion",
  id: card.id,
  questionText: card.questionText,
  answers: [card.correctAnswer, "something else"],
  correctAnswer: card.correctAnswer,
  explanation: null,
  domain: card.domain,
});

const renderPage = (cards: Card[] = CARDS, failures = 0) => {
  const client = createRecordingClient(({ operationName, variables }) => {
    if (operationName === "GetFlashCards") {
      if (failures-- > 0)
        return { data: null, errors: [new GraphQLError("no")] };
      const domain = variables.domain as string | null;
      const visible = domain ? cards.filter((c) => c.domain === domain) : cards;
      return { data: { flashCards: visible.map(toQuestion) } };
    }
    if (operationName === "GetQuestionDomains") {
      return { data: { questionDomains: ["Regulations", "Weather"] } };
    }
    if (operationName === "RecordReview") {
      return {
        data: {
          recordReview: {
            __typename: "SubmitAnswerResponse",
            success: true,
          },
        },
      };
    }
    return { data: null };
  });

  render(
    <client.Provider>
      <FlashCardsPage />
    </client.Provider>,
  );
  return client;
};

/** The value beneath a readout label, e.g. Mastered. */
const readout = (label: string) =>
  within(screen.getByText(label).parentElement!).getAllByText(/^\d+$/)[0]!
    .textContent;

// Leaves a shuffle in the order it was given.
beforeEach(() => {
  window.history.replaceState(null, "", "/");
  Object.assign(auth, { user: OPERATOR, loading: false, error: null });
  vi.spyOn(Math, "random").mockReturnValue(0.999);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("FlashCardsPage — triage", () => {
  it("shows the first card in the deck", async () => {
    renderPage();
    expect(
      await screen.findByText("Maximum altitude for a small UA?"),
    ).toBeInTheDocument();
  });

  it("Got It masters the card and moves to the next", async () => {
    const user = userEvent.setup();
    renderPage();

    await screen.findByText("Maximum altitude for a small UA?");
    expect(readout("Mastered")).toBe("0");

    await user.click(screen.getByRole("button", { name: /got it/i }));

    expect(
      await screen.findByText("Minimum flight visibility?"),
    ).toBeInTheDocument();
    expect(readout("Mastered")).toBe("1");
    expect(readout("Reviewed")).toBe("1");
  });

  it("Again sends the card to the back of the queue", async () => {
    const user = userEvent.setup();
    renderPage();

    await screen.findByText("Maximum altitude for a small UA?");
    await user.click(screen.getByRole("button", { name: /^again$/i }));

    // Second card is up, the first is requeued rather than mastered.
    expect(
      await screen.findByText("Minimum flight visibility?"),
    ).toBeInTheDocument();
    expect(readout("Mastered")).toBe("0");
    expect(readout("Requeued")).toBe("1");

    // Clear the rest of the deck; the requeued card comes back round.
    await user.click(screen.getByRole("button", { name: /got it/i }));
    await screen.findByText("Maximum groundspeed?");
    await user.click(screen.getByRole("button", { name: /got it/i }));

    expect(
      await screen.findByText("Maximum altitude for a small UA?"),
    ).toBeInTheDocument();
  });

  it("clears the deck once every card is mastered", async () => {
    const user = userEvent.setup();
    renderPage([CARDS[0]!]);

    await screen.findByText("Maximum altitude for a small UA?");
    await user.click(screen.getByRole("button", { name: /got it/i }));

    expect(await screen.findByText("Deck cleared: 1 of 1")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /run again/i }),
    ).toBeInTheDocument();
  });
});

describe("FlashCardsPage — keyboard", () => {
  it("2 masters the current card", async () => {
    const user = userEvent.setup();
    renderPage();

    await screen.findByText("Maximum altitude for a small UA?");
    await user.keyboard("2");

    expect(
      await screen.findByText("Minimum flight visibility?"),
    ).toBeInTheDocument();
    expect(readout("Mastered")).toBe("1");
  });

  it("1 requeues the current card", async () => {
    const user = userEvent.setup();
    renderPage();

    await screen.findByText("Maximum altitude for a small UA?");
    await user.keyboard("1");

    expect(
      await screen.findByText("Minimum flight visibility?"),
    ).toBeInTheDocument();
    expect(readout("Mastered")).toBe("0");
    expect(readout("Requeued")).toBe("1");
  });

  it("still takes 2 after the card was clicked", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Maximum altitude for a small UA?");
    await user.click(screen.getByRole("button", { name: /space to reveal/i }));
    await user.keyboard("2");
    expect(
      await screen.findByText("Minimum flight visibility?"),
    ).toBeInTheDocument();
  });

  it("leaves the browser's own shortcuts alone", async () => {
    const user = userEvent.setup();
    const { countOf } = renderPage();
    await screen.findByText("Maximum altitude for a small UA?");
    await user.keyboard("{Alt>}{ArrowLeft}{/Alt}");
    expect(readout("Reviewed")).toBe("0");
    expect(countOf("RecordReview")).toBe(0);
  });

  it("Space reveals the answer", async () => {
    const user = userEvent.setup();
    renderPage();

    await screen.findByText("Maximum altitude for a small UA?");
    const card = screen.getByRole("button", { name: /space to reveal/i });
    expect(card).toHaveAttribute("aria-pressed", "false");

    await user.keyboard(" ");

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: /space to return/i }),
      ).toHaveAttribute("aria-pressed", "true"),
    );
  });
});

describe("FlashCardsPage — domain filter", () => {
  it("opens on the topic it was linked to, until another is picked", async () => {
    window.history.replaceState(null, "", "/flash-cards?domain=Weather");
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Minimum flight visibility?");
    expect(screen.getByLabelText("Topic")).toHaveValue("Weather");
    await user.selectOptions(screen.getByLabelText("Topic"), "Regulations");
    await screen.findByText("Maximum altitude for a small UA?");
    expect(window.location.search).toBe("");
  });

  it("shows every card for a link to a topic that is not there", async () => {
    window.history.replaceState(null, "", "/flash-cards?domain=Renamed");
    renderPage();
    await screen.findByText("Maximum altitude for a small UA?");
    expect(screen.getByRole("option", { name: "All" })).toHaveProperty(
      "selected",
      true,
    );
    // And is not where the next visit opens.
    await waitFor(() =>
      expect(sessionStorage.getItem("flash-decks")).not.toContain("Renamed"),
    );
  });

  it("refetches for the chosen domain and restarts the session", async () => {
    const user = userEvent.setup();
    const { operations } = renderPage();

    await screen.findByText("Maximum altitude for a small UA?");
    await user.click(screen.getByRole("button", { name: /got it/i }));
    await screen.findByText("Minimum flight visibility?");
    expect(readout("Mastered")).toBe("1");

    await user.selectOptions(screen.getByLabelText("Topic"), "Weather");

    await waitFor(() => {
      const domains = operations
        .filter((op) => op.operationName === "GetFlashCards")
        .map((op) => op.variables.domain);
      expect(domains).toContain("Weather");
    });

    // Only the Weather card remains, and the counters start over.
    expect(
      await screen.findByText("Minimum flight visibility?"),
    ).toBeInTheDocument();
    await waitFor(() => expect(readout("Mastered")).toBe("0"));
  });
});

/**
 * Verdicts used to live only in component state, so a whole deck worked
 * through vanished on refresh and never reached domain accuracy or the streak.
 */
describe("FlashCardsPage — persistence", () => {
  it("records a Got It verdict as known", async () => {
    const user = userEvent.setup();
    const client = renderPage();

    await screen.findByText("Maximum altitude for a small UA?");
    await user.click(screen.getByRole("button", { name: /got it/i }));

    await waitFor(() => expect(client.countOf("RecordReview")).toBe(1));
    const call = client.operations.find(
      (op) => op.operationName === "RecordReview",
    );
    expect(call?.variables).toMatchObject({ questionId: "1", known: true });
  });

  it("records an Again verdict as not known", async () => {
    const user = userEvent.setup();
    const client = renderPage();

    await screen.findByText("Maximum altitude for a small UA?");
    await user.click(screen.getByRole("button", { name: /again/i }));

    await waitFor(() => expect(client.countOf("RecordReview")).toBe(1));
    const call = client.operations.find(
      (op) => op.operationName === "RecordReview",
    );
    expect(call?.variables).toMatchObject({ questionId: "1", known: false });
  });

  it("records one verdict per card, not one per render", async () => {
    const user = userEvent.setup();
    const client = renderPage();

    await screen.findByText("Maximum altitude for a small UA?");
    await user.click(screen.getByRole("button", { name: /got it/i }));
    await screen.findByText("Minimum flight visibility?");
    await user.click(screen.getByRole("button", { name: /got it/i }));

    await waitFor(() => expect(client.countOf("RecordReview")).toBe(2));
  });
});

describe("FlashCardsPage — a deck left part way", () => {
  const masterOne = async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Maximum altitude for a small UA?");
    await user.click(screen.getByRole("button", { name: /got it/i }));
    await screen.findByText("Minimum flight visibility?");
    return user;
  };

  it("is where it was after a refresh, with what changed in the bank", async () => {
    await masterOne();
    cleanup();
    renderPage([
      CARDS[0]!,
      CARDS[2]!,
      { ...CARDS[1]!, id: "4", questionText: "A new card?" },
    ]);
    // Card 2 has gone, and card 4 is added at the back.
    expect(await screen.findByText("Maximum groundspeed?")).toBeInTheDocument();
    expect(readout("Mastered")).toBe("1");
    await userEvent.click(screen.getByRole("button", { name: /got it/i }));
    expect(await screen.findByText("A new card?")).toBeInTheDocument();
  });

  it("is kept while another topic is open, which is the one reopened", async () => {
    const user = await masterOne();
    await user.selectOptions(screen.getByLabelText("Topic"), "Regulations");
    await screen.findByText("Maximum altitude for a small UA?");
    cleanup();

    renderPage();
    await screen.findByText("Maximum altitude for a small UA?");
    expect(screen.getByLabelText("Topic")).toHaveValue("Regulations");
    await user.selectOptions(screen.getByLabelText("Topic"), "All");
    await screen.findByText("Minimum flight visibility?");
    expect(readout("Mastered")).toBe("1");
  });

  it("is dealt again after Restart, and for another account", async () => {
    const user = await masterOne();
    const kept = sessionStorage.getItem("flash-decks")!;
    await user.click(screen.getByRole("button", { name: "Restart" }));
    await screen.findByText("Maximum altitude for a small UA?");
    cleanup();
    renderPage();
    await screen.findByText("Maximum altitude for a small UA?");
    expect(readout("Mastered")).toBe("0");
    cleanup();

    sessionStorage.setItem("flash-decks", kept.replace('"u1"', '"u2"'));
    renderPage();
    await screen.findByText("Maximum altitude for a small UA?");
    expect(readout("Mastered")).toBe("0");
  });
});

describe("FlashCardsPage — the deck", () => {
  it("is dealt in a new order", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    renderPage();
    expect(
      await screen.findByText("Minimum flight visibility?"),
    ).toBeInTheDocument();
  });

  it("is named by the question, then by the answer", async () => {
    const user = userEvent.setup();
    renderPage();
    const card = await screen.findByRole("button", {
      name: /maximum altitude for a small UA/i,
    });
    expect(card).not.toHaveAccessibleName(/400 feet/);
    await user.click(card);
    expect(card).toHaveAccessibleName(/400 feet AGL/);
  });

  it("offers another try when it fails", async () => {
    const user = userEvent.setup();
    renderPage(CARDS, 1);
    await user.click(await screen.findByRole("button", { name: "Try Again" }));
    expect(
      await screen.findByText("Maximum altitude for a small UA?"),
    ).toBeInTheDocument();
  });

  it("is in Spanish under /es", async () => {
    setPathname("/es/flash-cards");
    renderPage();
    expect(await screen.findByRole("button", { name: "La sé" })).toBeVisible();
    expect(screen.getByRole("option", { name: "Reglamento" })).toHaveValue(
      "Regulations",
    );
  });
});

describe("FlashCardsPage — signed out", () => {
  it("deals the deck, and says that nothing is saved", async () => {
    auth.user = null;
    const user = userEvent.setup();
    const client = renderPage([CARDS[0]!]);
    await screen.findByText("Maximum altitude for a small UA?");
    expect(screen.getByText(/these reviews are not saved/i)).toBeVisible();
    await user.click(screen.getByRole("button", { name: /got it/i }));
    await screen.findByText("Deck cleared: 1 of 1");
    expect(screen.queryByText(/recorded in your accuracy/i)).toBeNull();
    expect(client.countOf("RecordReview")).toBe(0);
    expect(routerMock.push).not.toHaveBeenCalled();
  });

  it("keeps the place for the next refresh, but not for an account", async () => {
    auth.user = null;
    renderPage();
    await screen.findByText("Maximum altitude for a small UA?");
    await userEvent.click(screen.getByRole("button", { name: /got it/i }));
    await screen.findByText("Minimum flight visibility?");
    cleanup();
    renderPage();
    await screen.findByText("Minimum flight visibility?");
    cleanup();
    auth.user = OPERATOR;
    renderPage();
    await screen.findByText("Maximum altitude for a small UA?");
  });

  it("deals nothing until it knows who is asking", () => {
    Object.assign(auth, { user: null, loading: true });
    const client = renderPage();
    expect(screen.getByRole("heading", { level: 1 })).toBeVisible();
    expect(client.countOf("GetFlashCards")).toBe(0);
  });
});
