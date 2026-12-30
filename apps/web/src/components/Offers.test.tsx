import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { TEST_OFFERS } from "@/test-utils/offers";
import type { Offer } from "@/lib/offers";

let catalog: Offer[] = TEST_OFFERS;
vi.mock("@/lib/offers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/offers")>();
  const offersFor: typeof actual.offersFor = (placement, options) =>
    actual.offersFor(placement, options, catalog);
  return { ...actual, offersFor };
});

import { Offers } from "./Offers";

beforeEach(() => {
  catalog = TEST_OFFERS;
});

afterEach(() => {
  vi.restoreAllMocks();
  sessionStorage.clear();
  delete window.gtag;
});

const fromClassroom = () =>
  vi
    .spyOn(document, "referrer", "get")
    .mockReturnValue("https://classroom.google.com/");

describe("Offers", () => {
  it("discloses the commission before the first link", () => {
    render(<Offers placement="practice" />);

    const disclosure = screen.getByText(/we may earn a commission/i);
    const link = screen.getByRole("link", { name: /course co/i });
    expect(
      disclosure.compareDocumentPosition(link) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("links straight to the merchant and marks the link sponsored", () => {
    render(<Offers placement="practice" />);

    const link = screen.getByRole("link", { name: /course co/i });
    expect(link).toHaveAttribute("href", "https://course.test/?ref=1");
    expect(link).toHaveAttribute("rel", "sponsored noopener");
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("carries Amazon's wording only beside an Amazon offer", () => {
    const { unmount } = render(<Offers placement="practice" />);
    expect(screen.getByText(/as an amazon associate/i)).toBeInTheDocument();
    unmount();

    render(<Offers placement="quiz_results" passed={false} />);
    expect(
      screen.queryByText(/as an amazon associate/i),
    ).not.toBeInTheDocument();
  });

  it("reports which offer was clicked, and where", () => {
    window.gtag = vi.fn();
    render(<Offers placement="quiz_results" passed={false} />);

    fireEvent.click(screen.getByRole("link", { name: /course co/i }));
    expect(window.gtag).toHaveBeenCalledWith("event", "affiliate_click", {
      offer: "test-course",
      category: "course",
      placement: "quiz_results",
    });
  });

  it("renders nothing when no offer is live", () => {
    catalog = [];
    const { container } = render(<Offers placement="practice" />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders nothing for a visit from Google Classroom", () => {
    fromClassroom();
    const { container } = render(<Offers placement="practice" />);
    expect(container).toBeEmptyDOMElement();
  });

  it("can say why the list is missing for a Classroom visit", () => {
    fromClassroom();
    render(<Offers placement="gear" hiddenNote="Not shown." />);
    expect(screen.getByText("Not shown.")).toBeInTheDocument();
  });

  /** Otherwise a Classroom visitor sees offers until hydration removes them. */
  it("puts neither offers nor the note in the server's HTML", () => {
    expect(
      renderToString(<Offers placement="gear" hiddenNote="Not shown." />),
    ).toBe("");
  });
});
