import { afterEach, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ErrorPage from "./error";
import NotFound from "./not-found";

afterEach(() => window.history.replaceState({}, "", "/"));

it("offers a way out of an address that does not exist", () => {
  window.history.replaceState({}, "", "/nope");
  render(<NotFound />);
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
    "There is no page at this address",
  );
  expect(screen.getByRole("link", { name: "Take a Run" })).toHaveAttribute(
    "href",
    "/quiz",
  );
});

it("speaks Spanish under /es", () => {
  window.history.replaceState({}, "", "/es/nada");
  render(<NotFound />);
  expect(screen.getByRole("link", { name: "Practicar" })).toHaveAttribute(
    "href",
    "/es/quiz",
  );
});

it("offers another try when a page breaks", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const retry = vi.fn();
  render(<ErrorPage error={new Error("boom")} retry={retry} />);
  // What broke is for the log, not for the visitor.
  expect(screen.queryByText(/boom/)).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Try Again" }));
  expect(retry).toHaveBeenCalledOnce();
});
