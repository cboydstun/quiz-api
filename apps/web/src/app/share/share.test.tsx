import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ReadUnavailableError } from "@/lib/server/cache";
import robots from "../robots";

const listDomains = vi.fn();
vi.mock("@/lib/server/bank", () => ({ listDomains: () => listDomains() }));

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

import SpanishSharePage from "../es/share/[card]/page";
import ChineseSharePage from "../zh/share/[card]/page";
import SharePage, { generateMetadata } from "./[card]/page";

const props = (card: string) => ({ params: Promise.resolve({ card }) });

describe("the shared score page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listDomains.mockResolvedValue(["Weather sources"]);
  });

  it("shows the score and offers a run", async () => {
    render(await SharePage(props("quiz-8-10-hard")));

    expect(screen.getByText("8 / 10")).toBeInTheDocument();
    expect(screen.getByText("80")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Take a Run" })).toHaveAttribute(
      "href",
      "/quiz",
    );
  });

  it("names a known domain and starts a run in it", async () => {
    render(await SharePage(props("quiz-8-10-hard-weather-sources")));

    expect(screen.getByText("Weather sources")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Take a Run" })).toHaveAttribute(
      "href",
      "/quiz?domain=Weather%20sources",
    );
  });

  it("never prints a domain the bank does not hold", async () => {
    const { container } = render(
      await SharePage(props("quiz-8-10-hard-buy-my-course")),
    );

    expect(screen.getByText("8 / 10")).toBeInTheDocument();
    expect(container.innerHTML).not.toMatch(/buy.my.course/i);
  });

  it("still shows the score when the database cannot be read", async () => {
    listDomains.mockRejectedValue(new ReadUnavailableError("listDomains"));
    render(await SharePage(props("quiz-8-10-hard-weather-sources")));

    expect(screen.getByText("8 / 10")).toBeInTheDocument();
  });

  it("sends a trail result to the trail", async () => {
    render(await SharePage(props("trail-2026-12-29-6-8-11-16-down")));

    expect(screen.getByText("6 / 8")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Fly Today's Trail" }),
    ).toHaveAttribute("href", "/trail");
  });

  it("is all in Spanish under /es, and leads on in Spanish", async () => {
    render(await SpanishSharePage(props("quiz-8-10-hard-weather-sources")));
    expect(screen.getByText("Fuentes meteorológicas")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Practicar" })).toHaveAttribute(
      "href",
      "/es/quiz?domain=Weather%20sources",
    );
  });

  it("is all in Chinese under /zh, and leads on in Chinese", async () => {
    render(await ChineseSharePage(props("quiz-8-10-hard-weather-sources")));
    expect(screen.getByText("气象信息来源")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "开始练习" })).toHaveAttribute(
      "href",
      "/zh/quiz?domain=Weather%20sources",
    );
  });

  it("404s an impossible score", async () => {
    await expect(SharePage(props("quiz-11-10-hard"))).rejects.toThrow(
      "NEXT_NOT_FOUND",
    );
  });

  it("puts the score in both preview titles and stays out of the index", async () => {
    const metadata = await generateMetadata(props("quiz-8-10-hard"));

    expect(metadata.openGraph?.title).toMatch(/8\/10/);
    expect(metadata.twitter?.title).toMatch(/8\/10/);
    expect(metadata.robots).toMatchObject({ index: false });
  });

  // A disallow would also stop X and Reddit from fetching the preview.
  it("is not disallowed in robots.txt", () => {
    expect(JSON.stringify(robots())).not.toContain("/share");
  });
});
