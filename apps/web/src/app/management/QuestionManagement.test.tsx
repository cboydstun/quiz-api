import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Question, User } from "@/types";
import QuestionManagement from "./QuestionManagement";

const editor: User = {
  id: "u1",
  username: "amelia",
  email: "amelia@example.com",
  role: "EDITOR",
};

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

const noop = () => {};

const renderTable = (
  props: Partial<Parameters<typeof QuestionManagement>[0]> = {},
) => {
  const handleUpdateQuestion = vi.fn();
  render(
    <QuestionManagement
      user={editor}
      questionsData={{ questions }}
      handleCreateQuestion={noop}
      handleUpdateQuestion={handleUpdateQuestion}
      handleDeleteQuestion={noop}
      editingQuestion={null}
      setEditingQuestion={noop}
      {...props}
    />,
  );
  return { handleUpdateQuestion };
};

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
    render(
      <QuestionManagement
        user={editor}
        questionsData={{ questions: null }}
        handleCreateQuestion={noop}
        handleUpdateQuestion={noop}
        handleDeleteQuestion={noop}
        editingQuestion={null}
        setEditingQuestion={noop}
      />,
    );
    // The design system renders an explicit empty-state row rather than an
    // empty body, so the assertion is on the message rather than a row count.
    expect(screen.getByText("No questions match.")).toBeInTheDocument();
  });
});

describe("QuestionManagement editing", () => {
  it("passes the edited question to the save handler", async () => {
    const user = userEvent.setup();
    const editing = questions[1];
    const { handleUpdateQuestion } = renderTable({ editingQuestion: editing });

    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(handleUpdateQuestion).toHaveBeenCalledWith(editing.id, editing);
  });
});

describe("QuestionManagement editing", () => {
  it("leaves commas and line breaks as they are, and lets one be added", async () => {
    const user = userEvent.setup();
    const question = makeQuestion({
      prompt: "The rule.\n\nSource: x",
      answers: ["Yes, at night", "No"],
    });
    const save = vi.fn();
    function Table() {
      const [editing, setEditing] = useState<Question | null>(question);
      return (
        <QuestionManagement
          user={{ ...editor, role: "ADMIN" }}
          questionsData={{ questions: [question] }}
          handleCreateQuestion={noop}
          handleUpdateQuestion={save}
          handleDeleteQuestion={noop}
          editingQuestion={editing}
          setEditingQuestion={setEditing}
        />
      );
    }
    render(<Table />);
    expect(screen.getByRole("textbox", { name: "prompt" })).toHaveValue(
      question.prompt,
    );
    await user.type(
      screen.getByRole("textbox", { name: "answers" }),
      "{Enter}Yes, in Class G",
    );
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(save.mock.calls[0]![1].answers).toEqual([
      "Yes, at night",
      "No",
      "Yes, in Class G",
    ]);
  });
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

  it("keeps the note in step with the edit, and the row until it is saved", async () => {
    const user = userEvent.setup();
    const question = makeQuestion({
      hint: "The answer is fog.",
      answers: ["Fog", "Haze"],
      correctAnswer: "Fog",
      explanation: "Because.",
      domain: "Weather",
    });
    function Editing() {
      const [editing, setEditing] = useState<Question | null>(question);
      return (
        <QuestionManagement
          user={editor}
          questionsData={{ questions: [question] }}
          handleCreateQuestion={noop}
          handleUpdateQuestion={noop}
          handleDeleteQuestion={noop}
          editingQuestion={editing}
          setEditingQuestion={setEditing}
        />
      );
    }
    render(<Editing />);
    await user.click(
      screen.getByRole("checkbox", {
        name: "Only questions worth another look",
      }),
    );
    const hint = screen.getByRole("textbox", { name: "hint" });
    await user.clear(hint);
    await user.type(hint, "Look down.");
    expect(screen.queryByText("Hint gives the answer")).not.toBeInTheDocument();
    expect(hint).toHaveValue("Look down.");
  });
});
