import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { setRunActive } from "@/lib/active-run";
import { routerMock } from "../../vitest.setup";

const nav = vi.hoisted(() => ({ pathname: "/quiz" }));
vi.mock("next/navigation", () => ({
  useRouter: () => routerMock,
  usePathname: () => nav.pathname,
}));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: null, loading: false, logout: vi.fn() }),
}));

import Navbar from "./Navbar";

beforeEach(() => {
  nav.pathname = "/quiz";
  window.history.replaceState(null, "", "/quiz?domain=Regulations");
});
afterEach(() => {
  setRunActive(false);
  window.history.replaceState(null, "", "/");
});

it("changes language on the same page, keeping what it was asked for", async () => {
  render(<Navbar />);
  await userEvent.click(screen.getByRole("link", { name: "ES: Español" }));
  expect(routerMock.push).toHaveBeenCalledWith("/es/quiz?domain=Regulations");
});

it("asks before losing a run", async () => {
  setRunActive(true);
  render(<Navbar />);
  await userEvent.click(screen.getByRole("link", { name: "ES: Español" }));
  expect(routerMock.push).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

  await userEvent.click(screen.getByRole("link", { name: "ES: Español" }));
  await userEvent.click(
    screen.getByRole("button", { name: "Change Language" }),
  );
  expect(routerMock.push).toHaveBeenCalledOnce();
});

it("speaks Spanish, and leads to English pages where there is no Spanish one", () => {
  nav.pathname = "/es/quiz";
  render(<Navbar />);
  expect(screen.getByRole("link", { name: "Examen" })).toHaveAttribute(
    "href",
    "/es/exam",
  );
  expect(screen.getByRole("link", { name: "Ruta" })).toHaveAttribute(
    "href",
    "/trail",
  );
  expect(screen.getByRole("button", { name: "Entrar" })).toBeVisible();
});
