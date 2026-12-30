import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ShareCard } from "@/lib/share";
import { setPathname } from "../../vitest.setup";
import { ShareScore } from "./ShareScore";

const card: ShareCard = {
  kind: "quiz",
  correct: 8,
  total: 10,
  difficulty: "HARD",
};
const LINK = `${window.location.origin}/share/quiz-8-10-hard`;

const stubShare = (share: unknown) =>
  Object.defineProperty(navigator, "share", {
    value: share,
    configurable: true,
  });

afterEach(() => {
  Reflect.deleteProperty(navigator, "share");
  vi.restoreAllMocks();
});

describe("ShareScore", () => {
  it("prefills the X and Reddit posts", () => {
    render(<ShareScore card={card} />);

    const href = (name: string) =>
      new URL(screen.getByRole("link", { name }).getAttribute("href")!);
    expect(href("Post to X").searchParams.get("url")).toBe(LINK);
    expect(href("Post to X").searchParams.get("text")).toContain("8/10");
    expect(href("Post to Reddit").searchParams.get("url")).toBe(LINK);
    expect(href("Post to Reddit").searchParams.get("title")).toContain("8/10");
  });

  it("shares the Spanish page from a Spanish page", () => {
    setPathname("/es/quiz");
    render(<ShareScore card={card} />);
    const post = screen.getByRole("link", { name: "Publicar en X" });
    const { searchParams } = new URL(post.getAttribute("href")!);
    expect(searchParams.get("url")).toBe(
      `${window.location.origin}/es/share/quiz-8-10-hard`,
    );
    expect(searchParams.get("text")).toContain("Saqué 8/10");
  });

  it("offers the native sheet only where there is one", () => {
    render(<ShareScore card={card} />);
    expect(
      screen.queryByRole("button", { name: "Share…" }),
    ).not.toBeInTheDocument();
  });

  it("hands the score to the native sheet", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    stubShare(share);
    render(<ShareScore card={card} />);

    await userEvent.click(screen.getByRole("button", { name: "Share…" }));
    expect(share).toHaveBeenCalledWith({
      text: expect.stringContaining("8/10"),
      url: LINK,
    });
  });

  it("says nothing when the sheet is dismissed", async () => {
    stubShare(
      vi.fn().mockRejectedValue(new DOMException("closed", "AbortError")),
    );
    render(<ShareScore card={card} />);

    await userEvent.click(screen.getByRole("button", { name: "Share…" }));
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("copies the link and says so", async () => {
    const user = userEvent.setup();
    render(<ShareScore card={card} />);

    await user.click(screen.getByRole("button", { name: "Copy Link" }));
    expect(await screen.findByText("Link copied")).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toBe(LINK);
  });

  it("shows the link when the clipboard refuses", async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(
      new Error("denied"),
    );
    render(<ShareScore card={card} />);

    await user.click(screen.getByRole("button", { name: "Copy Link" }));
    expect(await screen.findByText(LINK)).toBeInTheDocument();
  });

  it("renders nothing for a result that could not be opened", () => {
    const { container } = render(
      <ShareScore
        card={{ kind: "record", points: 0, answered: 5, correct: 6 }}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
