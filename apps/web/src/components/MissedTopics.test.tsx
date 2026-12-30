import { expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { setPathname } from "../../vitest.setup";
import { MissedTopics } from "./MissedTopics";

const run = (...rows: [string | null, "right" | "wrong" | "blank"][]) => ({
  questions: rows.map(([domain], i) => ({ id: `q${i}`, domain })),
  breakdown: rows.flatMap(([, how], i) =>
    how === "blank"
      ? []
      : [
          {
            questionId: `q${i}`,
            isCorrect: how === "right",
            correctAnswer: "a",
            explanation: null,
            points: 1,
          },
        ],
  ),
});

it("names the three topics missed most, blanks included", () => {
  render(
    <MissedTopics
      {...run(
        ["Maintenance", "wrong"],
        ["Regulations", "wrong"],
        ["Regulations", "blank"],
        ["Weather sources", "right"],
        ["Night operations", "wrong"],
        ["Radio procedures", "wrong"],
        [null, "wrong"],
      )}
    />,
  );
  expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual([
    expect.stringMatching(/^Regulations 2 missed/),
    expect.stringMatching(/^Maintenance 1 missed/),
    expect.stringMatching(/^Night operations 1 missed/),
  ]);
  expect(
    screen.getByRole("link", { name: "Questions: Night operations" }),
  ).toHaveAttribute("href", "/practice/night-operations");
  expect(
    screen.getByRole("link", { name: "Flash Cards: Night operations" }),
  ).toHaveAttribute("href", "/flash-cards?domain=Night%20operations");
});

it("is not there when nothing was missed", () => {
  const { container } = render(
    <MissedTopics {...run(["Regulations", "right"], [null, "wrong"])} />,
  );
  expect(container).toBeEmptyDOMElement();
});

it("links to the Spanish pages under /es", () => {
  setPathname("/es/exam");
  render(<MissedTopics {...run(["Maintenance", "wrong"])} />);
  expect(
    screen.getByRole("link", { name: "Preguntas: Mantenimiento" }),
  ).toHaveAttribute("href", "/es/practice/maintenance");
});
