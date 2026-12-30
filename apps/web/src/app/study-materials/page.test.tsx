import { expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { EXAM_AREAS, EXAM_ITEMS } from "@quiz/graphql";
import { StudyMaterialsView } from "@/views/StudyMaterialsView";
import StudyMaterialsPage from "./page";

it("states the current test format, as the practice exam uses it", () => {
  render(<StudyMaterialsPage />);
  const format = within(
    screen.getByRole("region", { name: "What the test looks like" }),
  );
  expect(format.getByText(String(EXAM_ITEMS))).toBeVisible();
  for (const { name, items } of EXAM_AREAS)
    expect(format.getByText(name).closest("li")).toHaveTextContent(
      `${name}${items}`,
    );
  expect(
    format.getByRole("link", { name: "Take a Practice Exam" }),
  ).toHaveAttribute("href", "/exam");
});

it("is all in Spanish under /es", () => {
  render(<StudyMaterialsView locale="es" />);
  expect(
    screen.getByRole("heading", { name: "Cómo es el examen" }),
  ).toBeVisible();
  expect(
    screen.getByRole("link", { name: "Hacer un examen de práctica" }),
  ).toHaveAttribute("href", "/es/exam");
});
