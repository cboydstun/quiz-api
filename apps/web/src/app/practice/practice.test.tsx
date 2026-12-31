import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { ReadUnavailableError } from "@/lib/server/cache";

const listDomains = vi.fn();
const listPublishedQuestions = vi.fn();
const countByDomain = vi.fn();

vi.mock("@/lib/server/bank", () => ({
  listDomains: (options?: { fresh?: boolean }) => listDomains(options),
  listPublishedQuestions: (domain: string) => listPublishedQuestions(domain),
  countByDomain: () => countByDomain(),
}));

const listPostsAbout = vi.fn();
vi.mock("@/lib/server/blog", () => ({
  listPostsAbout: (slug: string) => listPostsAbout(slug),
}));

const notFound = vi.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});
vi.mock("next/navigation", async () => ({
  usePathname: () => "/practice",
  notFound: () => notFound(),
}));

vi.mock("@/lib/offers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/offers")>();
  const { TEST_OFFERS } = await import("@/test-utils/offers");
  const offersFor: typeof actual.offersFor = (placement, options) =>
    actual.offersFor(placement, options, TEST_OFFERS);
  return { ...actual, offersFor };
});

import {
  pageNumber,
  practiceDomainMetadata,
  PracticeDomainView,
} from "@/views/PracticeDomainView";
import { PracticeIndexView } from "@/views/PracticeIndexView";

const PracticeIndexPage = () => PracticeIndexView({ locale: "en" });
const PracticeDomainPage = async ({
  params,
}: {
  params: Promise<{ domain: string }>;
}) => PracticeDomainView({ slug: (await params).domain, locale: "en" });

const QUESTION = {
  id: "q1",
  questionText: "What is the maximum altitude for a small UA?",
  answers: ["400 feet AGL", "500 feet AGL"],
  correctAnswer: "400 feet AGL",
  explanation: "107.51(b) caps it at 400 feet above ground level.",
  hint: null,
};

/**
 * These pages exist to be readable — and indexable — without an account. Every
 * other content surface is a client component behind Apollo, so a crawler gets
 * an empty shell; the whole question bank was invisible to search.
 */
describe("the published practice pages", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listDomains.mockResolvedValue(["Regulations", "Airspace classification"]);
    listPublishedQuestions.mockResolvedValue([QUESTION]);
    listPostsAbout.mockResolvedValue([]);
    countByDomain.mockResolvedValue({
      Regulations: 12,
      "Airspace classification": 12,
    });
  });

  it("lists every knowledge area with its question count", async () => {
    render(await PracticeIndexPage());

    expect(screen.getByText("Regulations")).toBeInTheDocument();
    expect(screen.getByText("Airspace classification")).toBeInTheDocument();
    expect(screen.getAllByText("12 questions").length).toBe(2);
  });

  it("links each area to its own page by slug", async () => {
    render(await PracticeIndexPage());

    expect(
      screen.getByRole("link", { name: /airspace classification/i }),
    ).toHaveAttribute("href", "/practice/airspace-classification");
  });

  it("renders the question, its answer and its explanation as text", async () => {
    render(
      await PracticeDomainPage({
        params: Promise.resolve({ domain: "regulations" }),
      }),
    );

    expect(screen.getByText(QUESTION.questionText)).toBeInTheDocument();
    expect(screen.getByText("400 feet AGL")).toBeInTheDocument();
    expect(screen.getByText(QUESTION.explanation)).toBeInTheDocument();
    // The wrong answer is on the page too — a question with one option shown
    // is not a practice question.
    expect(screen.getByText("500 feet AGL")).toBeInTheDocument();
  });

  /**
   * The structured data is what turns the page into an expandable search
   * result rather than a plain blue link.
   */
  it("emits Quiz structured data carrying the accepted answer", async () => {
    const { container } = render(
      await PracticeDomainPage({
        params: Promise.resolve({ domain: "regulations" }),
      }),
    );

    const script = container.querySelector(
      'script[type="application/ld+json"]',
    );
    expect(script).not.toBeNull();

    const data = JSON.parse(script!.textContent!);
    expect(data["@type"]).toBe("Quiz");
    expect(data.hasPart[0].acceptedAnswer.text).toBe("400 feet AGL");
    expect(data.hasPart[0].suggestedAnswer[0].text).toBe("500 feet AGL");
  });

  it("offers a run on the same domain", async () => {
    render(
      await PracticeDomainPage({
        params: Promise.resolve({ domain: "regulations" }),
      }),
    );

    const links = screen
      .getAllByRole("link")
      .map((link) => link.getAttribute("href"));
    expect(links).toContain("/quiz?domain=Regulations");
    expect(links).toContain("/flash-cards?domain=Regulations");
  });

  it("404s a slug that matches no domain", async () => {
    await expect(
      PracticeDomainPage({
        params: Promise.resolve({ domain: "underwater-basket-weaving" }),
      }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(notFound).toHaveBeenCalled();
  });

  /**
   * The bug this replaced: a slow database read came back as "no domains",
   * and pages that exist were served to crawlers as 404s.
   */
  it("fails, and does not 404, when the domain list cannot be read", async () => {
    listDomains.mockRejectedValue(new Error("unavailable"));
    const params = Promise.resolve({ domain: "regulations" });

    await expect(PracticeDomainPage({ params })).rejects.toThrow("unavailable");
    expect(notFound).not.toHaveBeenCalled();
  });

  /** The 404 is cached with the page, so an old list must not decide it. */
  it("checks a fresh list before calling a slug unknown", async () => {
    listDomains.mockImplementation(async (options?: { fresh?: boolean }) =>
      options?.fresh ? ["Regulations", "Drone law"] : ["Regulations"],
    );

    render(
      await PracticeDomainPage({
        params: Promise.resolve({ domain: "drone-law" }),
      }),
    );
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Drone law",
    );
    expect(notFound).not.toHaveBeenCalled();
  });

  it("lists the areas without counts when only the counts fail", async () => {
    countByDomain.mockRejectedValue(new ReadUnavailableError("test"));

    render(await PracticeIndexPage());

    expect(screen.getByText("Regulations")).toBeInTheDocument();
    expect(screen.queryByText(/\d+ questions?$/)).not.toBeInTheDocument();
  });

  it("fails rather than cache a page with its questions missing", async () => {
    listPublishedQuestions.mockRejectedValue(new Error("unavailable"));
    const params = Promise.resolve({ domain: "regulations" });

    await expect(PracticeDomainPage({ params })).rejects.toThrow("unavailable");
  });

  it("keeps a closing script tag in a question inside the JSON-LD", async () => {
    const questionText = "What does </script><b>x</b> do?";
    listPublishedQuestions.mockResolvedValue([{ ...QUESTION, questionText }]);

    const { container } = render(
      await PracticeDomainPage({
        params: Promise.resolve({ domain: "regulations" }),
      }),
    );
    const html = container.querySelector(
      'script[type="application/ld+json"]',
    )!.innerHTML;

    expect(html).not.toContain("</script>");
    expect(JSON.parse(html).hasPart[0].name).toBe(questionText);
  });

  it("says so plainly when a domain has no published questions", async () => {
    listPublishedQuestions.mockResolvedValue([]);

    render(
      await PracticeDomainPage({
        params: Promise.resolve({ domain: "regulations" }),
      }),
    );

    expect(
      screen.getByText(/no questions have been published/i),
    ).toBeInTheDocument();
  });

  it("says so when nothing has been classified", async () => {
    listDomains.mockResolvedValue([]);

    render(await PracticeIndexPage());

    expect(
      screen.getByText(/no questions have been classified yet/i),
    ).toBeInTheDocument();
  });

  it("puts study offers after the questions", async () => {
    render(
      await PracticeDomainPage({
        params: Promise.resolve({ domain: "regulations" }),
      }),
    );

    const offer = screen.getByRole("link", { name: /course co/i });
    expect(
      screen.getByText(QUESTION.questionText).compareDocumentPosition(offer) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      screen.queryByRole("link", { name: /drone co/i }),
    ).not.toBeInTheDocument();
  });
});

describe("a topic with more than one page of questions", () => {
  const MANY = Array.from({ length: 101 }, (_, i) => ({
    ...QUESTION,
    id: `q${i + 1}`,
    questionText: `Question number ${i + 1}?`,
  }));
  beforeEach(() => {
    vi.clearAllMocks();
    listDomains.mockResolvedValue(["Regulations"]);
    listPublishedQuestions.mockResolvedValue(MANY);
  });

  it("shows every question on one page or the other", async () => {
    const slug = "regulations";
    const { unmount } = render(
      await PracticeDomainView({ slug, locale: "en" }),
    );
    expect(screen.getByText(/^101 practice questions/)).toBeInTheDocument();
    expect(screen.getByText("Question number 100?")).toBeInTheDocument();
    expect(screen.queryByText("Question number 101?")).toBeNull();
    expect(screen.getByRole("link", { name: "Page 2" })).toHaveAttribute(
      "href",
      "/practice/regulations/2",
    );
    unmount();

    render(await PracticeDomainView({ slug, locale: "es", page: 2 }));
    expect(screen.getByText("Question number 101?")).toBeInTheDocument();
    expect(screen.getByText("101")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Página 1" })).toHaveAttribute(
      "href",
      "/es/practice/regulations",
    );
    expect(screen.getByRole("link", { name: "Página 2" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("points at the posts on its topic that this language has", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    listPostsAbout.mockResolvedValue([
      {
        slug: "both",
        title: "In both",
        titleEs: "En los dos",
        descriptionEs: "x",
      },
      { slug: "english", title: "English only", titleEs: null },
    ]);
    const { unmount } = render(
      await PracticeDomainView({ slug: "regulations", locale: "es" }),
    );
    expect(screen.getByRole("link", { name: "En los dos" })).toHaveAttribute(
      "href",
      "/es/blog/both",
    );
    expect(screen.queryByText("English only")).not.toBeInTheDocument();
    unmount();

    // The questions are the page. It stands without the posts.
    listPostsAbout.mockRejectedValue(new ReadUnavailableError("posts"));
    render(await PracticeDomainView({ slug: "regulations", locale: "en" }));
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
  });

  it("gives the second page an address and a title of its own", async () => {
    // An address with no page must not carry the home page's title.
    expect(await practiceDomainMetadata("nothing", "en")).toEqual({
      title: "Page Not Found",
    });
    expect(await practiceDomainMetadata("nothing", "es")).toEqual({
      title: "Página no encontrada",
    });

    const meta = await practiceDomainMetadata("regulations", "en", 2);
    expect(meta.title).toEqual({
      absolute: "Regulations: Part 107 Questions and Answers (Page 2)",
    });
    expect(meta.alternates?.canonical).toBe("/practice/regulations/2");
  });

  it("has no third page, and no second address for the first", async () => {
    await expect(
      PracticeDomainView({ slug: "regulations", locale: "en", page: 3 }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(["1", "0", "02", "x", "2.5", "10", "2"].map(pageNumber)).toEqual([
      null,
      null,
      null,
      null,
      null,
      10,
      2,
    ]);
  });
});

describe("in Spanish", () => {
  it("translates the topic and links to the Spanish run", async () => {
    listDomains.mockResolvedValue(["Weather sources"]);
    listPublishedQuestions.mockResolvedValue([]);
    render(await PracticeDomainView({ slug: "weather-sources", locale: "es" }));
    expect(
      screen.getByRole("heading", { level: 1, name: /Fuentes meteorológicas/ }),
    ).toBeVisible();
    expect(
      screen.getByRole("link", { name: /Practicar Fuentes/ }),
    ).toHaveAttribute("href", "/es/quiz?domain=Weather%20sources");
  });
});
