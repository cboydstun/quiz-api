import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Question } from "@/types";
import QuestionManagement from "./QuestionManagement";

const makeQuestion = (overrides: Partial<Question>): Question => ({
  id: "q1",
  prompt: "Prompt",
  questionText: "Question text",
  answers: ["a", "b"],
  correctAnswer: "a",
  hint: "hint",
  points: 1,
  createdBy: { id: "u1", username: "amelia" },
  ...overrides,
});

const questions: Question[] = [
  makeQuestion({
    id: "q1",
    prompt: "Charlie prompt",
    questionText: "Zulu question",
    correctAnswer: "Class B",
    answers: ["Class B", "Class G"],
    points: 30,
    createdBy: { id: "u2", username: "zara" },
  }),
  makeQuestion({
    id: "q2",
    prompt: "Alpha prompt",
    questionText: "Yankee question",
    correctAnswer: "Fog",
    answers: ["Fog", "Haze"],
    points: 10,
    createdBy: { id: "u1", username: "amelia" },
  }),
  makeQuestion({
    id: "q3",
    prompt: "Bravo prompt",
    questionText: "Xray question",
    correctAnswer: "VLOS",
    answers: ["VLOS", "BVLOS"],
    points: 20,
    createdBy: { id: "u3", username: "milo" },
  }),
];

const renderTable = (
  props: Partial<Parameters<typeof QuestionManagement>[0]> = {},
) => render(<QuestionManagement questionsData={{ questions }} {...props} />);

/** First cell of each body row, in render order. */
const promptColumn = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("cell")[0].textContent);

describe("QuestionManagement sorting", () => {
  it("sorts by prompt ascending by default", () => {
    renderTable();
    expect(promptColumn()).toEqual([
      "Alpha prompt",
      "Bravo prompt",
      "Charlie prompt",
    ]);
  });

  it.each([
    ["Question Text", ["Bravo prompt", "Alpha prompt", "Charlie prompt"]],
    ["Correct Answer", ["Charlie prompt", "Alpha prompt", "Bravo prompt"]],
    ["Created By", ["Alpha prompt", "Bravo prompt", "Charlie prompt"]],
  ])(
    "sorts by the multi-word column %s",
    async (columnLabel, expectedOrder) => {
      // Deriving the sort key from the label used to lowercase it into
      // "questiontext", which matched no field and silently did nothing.
      const user = userEvent.setup();
      renderTable();
      await user.click(
        within(screen.getByRole("table")).getByText(columnLabel),
      );
      expect(promptColumn()).toEqual(expectedOrder);
    },
  );

  it("sorts points numerically, not lexicographically", async () => {
    const user = userEvent.setup();
    renderTable();
    await user.click(within(screen.getByRole("table")).getByText("Points"));
    expect(promptColumn()).toEqual([
      "Alpha prompt", // 10
      "Bravo prompt", // 20
      "Charlie prompt", // 30
    ]);
  });

  it("reverses direction when the same column is clicked twice", async () => {
    const user = userEvent.setup();
    renderTable();
    await user.click(within(screen.getByRole("table")).getByText("Prompt"));
    expect(promptColumn()).toEqual([
      "Charlie prompt",
      "Bravo prompt",
      "Alpha prompt",
    ]);
  });
});

describe("QuestionManagement search", () => {
  it("matches on answers", async () => {
    const user = userEvent.setup();
    renderTable();
    await user.type(
      screen.getByPlaceholderText("Search questions..."),
      "BVLOS",
    );
    expect(promptColumn()).toEqual(["Bravo prompt"]);
  });

  it("matches on the creating user's name", async () => {
    const user = userEvent.setup();
    renderTable();
    await user.type(screen.getByPlaceholderText("Search questions..."), "milo");
    expect(promptColumn()).toEqual(["Bravo prompt"]);
  });

  it("tolerates a null questions list", () => {
    renderTable({ questionsData: { questions: null } });
    // The design system renders an explicit empty-state row rather than an
    // empty body, so the assertion is on the message rather than a row count.
    expect(screen.getByText("No questions match.")).toBeInTheDocument();
  });
});

it("shows the bank and offers no way to change it", () => {
  renderTable();
  expect(screen.getByText(/locked to its cited sources/)).toBeVisible();
  // Sorting is all the table's buttons do.
  for (const button of screen.getAllByRole("button"))
    expect(button.closest("th")).not.toBeNull();
  expect(screen.getAllByRole("textbox")).toHaveLength(1);
});

describe("QuestionManagement with gaps in the bank", () => {
  const bank = {
    questions: [
      makeQuestion({ id: "1", prompt: "P1", hint: "bravo" }),
      makeQuestion({ id: "2", prompt: "P2", hint: undefined }),
      makeQuestion({ id: "3", prompt: "P3", hint: "alpha" }),
    ],
  };
  const prompts = () =>
    screen
      .getAllByRole("row")
      .slice(1)
      .map((row) => within(row).getAllByRole("cell")[0].textContent);

  it("sorts a column that is empty for some, with those last", async () => {
    renderTable({ questionsData: bank });
    const header = screen.getByRole("button", { name: /hint/i });
    await userEvent.click(header);
    expect(prompts()).toEqual(["P3", "P1", "P2"]);
    await userEvent.click(header);
    expect(prompts()).toEqual(["P1", "P3", "P2"]);
  });

  it("searches what the table shows and nothing else", async () => {
    renderTable({ questionsData: bank });
    await userEvent.type(screen.getByLabelText("Search questions"), "null");
    expect(screen.getByText("No questions match.")).toBeVisible();
  });

  it("notes what is worth another look, and lists only those on request", async () => {
    const user = userEvent.setup();
    const sound = {
      hint: "Think of the busiest airports.",
      explanation: "It surrounds them.",
      domain: "Airspace",
    };
    renderTable({
      questionsData: {
        questions: [
          { ...questions[0]!, ...sound },
          { ...questions[1]!, ...sound, hint: "It is fog." },
        ],
      },
    });
    expect(screen.getAllByText("Hint gives the answer")).toHaveLength(1);

    await user.click(
      screen.getByRole("checkbox", {
        name: "Only questions worth another look",
      }),
    );
    expect(screen.getByText("Yankee question")).toBeInTheDocument();
    expect(screen.queryByText("Zulu question")).not.toBeInTheDocument();
  });
});
