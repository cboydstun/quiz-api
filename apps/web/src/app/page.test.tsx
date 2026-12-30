import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ReadUnavailableError } from "@/lib/server/cache";

const listDomains = vi.fn();
const countQuestions = vi.fn();
const countUsers = vi.fn();

vi.mock("@/lib/server/bank", () => ({
  listDomains: () => listDomains(),
  countQuestions: () => countQuestions(),
}));
vi.mock("@/lib/server/users", () => ({ countUsers: () => countUsers() }));

import { HomeView } from "@/views/HomeView";

const Home = () => HomeView({ locale: "en" });

describe("the landing page", () => {
  beforeEach(() => {
    listDomains.mockResolvedValue(["Regulations", "Night operations"]);
    countQuestions.mockResolvedValue(196);
    countUsers.mockResolvedValue(66);
  });

  it("shows the bank size and links each domain", async () => {
    render(await Home());

    expect(screen.getByText("196")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /night operations/i }),
    ).toHaveAttribute("href", "/practice/night-operations");
  });

  it("keeps a Spanish visitor on Spanish pages", async () => {
    render(await HomeView({ locale: "es" }));
    for (const link of screen.getAllByRole("link"))
      expect(link.getAttribute("href")).toMatch(/^\/es(\/|$)/);
  });

  it("still renders when nothing can be read, and claims no zeroes", async () => {
    for (const read of [listDomains, countQuestions, countUsers]) {
      read.mockImplementation(() =>
        Promise.reject(new ReadUnavailableError("test")),
      );
    }
    render(await Home());

    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(screen.getAllByText("—")).toHaveLength(2);
    expect(screen.queryByText("0")).not.toBeInTheDocument();
    expect(screen.queryByText("Domains Covered")).not.toBeInTheDocument();
  });
});
