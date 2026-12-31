import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { TEST_OFFERS } from "@/test-utils/offers";

const post = {
  slug: "night-flying",
  title: "Night flying",
  description: "About it",
  body: "Try [the questions](/practice/regulations) or [the FAA](https://www.faa.gov).",
  titleEs: "Volar de noche" as string | null,
  descriptionEs: "Sobre esto" as string | null,
  bodyEs:
    "Pruebe [las preguntas](/practice/regulations) o [la FAA](https://www.faa.gov)." as
      string | null,
  publishAt: new Date("2026-12-01T14:00:00Z"),
  updatedAt: new Date("2026-12-01T14:00:00Z"),
};
const englishOnly = {
  ...post,
  slug: "english-only",
  title: "English only",
  titleEs: null,
  descriptionEs: null,
  bodyEs: null,
};
const { findPost, listPosts, redirect, notFound } = vi.hoisted(() => ({
  findPost: vi.fn(),
  listPosts: vi.fn(),
  redirect: vi.fn((to: string) => {
    throw new Error(`redirect ${to}`);
  }),
  notFound: vi.fn(() => {
    throw new Error("not found");
  }),
}));
vi.mock("@/lib/server/blog", () => ({ findPost, listPosts }));
vi.mock("next/navigation", () => ({
  redirect,
  notFound,
  usePathname: () => "/blog/night-flying",
}));
vi.mock("@/lib/offers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/offers")>();
  const offersFor: typeof actual.offersFor = (placement, options) =>
    actual.offersFor(placement, options, TEST_OFFERS);
  return { ...actual, offersFor };
});

import { blogIndexMetadata, BlogIndexView } from "./BlogIndexView";
import { blogPostMetadata, BlogPostView } from "./BlogPostView";

beforeEach(() => {
  findPost.mockImplementation(async (slug: string) =>
    [post, englishOnly].find((p) => p.slug === slug),
  );
  listPosts.mockResolvedValue([post, englishOnly]);
});

describe("a post", () => {
  it("is shown in Spanish, with its links to Spanish pages", async () => {
    render(await BlogPostView({ slug: post.slug, locale: "es" }));
    expect(
      screen.getByRole("heading", { level: 1, name: "Volar de noche" }),
    ).toBeVisible();
    expect(screen.getByText("1 de diciembre de 2026")).toBeVisible();
    expect(screen.getByRole("link", { name: "las preguntas" })).toHaveAttribute(
      "href",
      "/es/practice/regulations",
    );
    expect(screen.getByRole("link", { name: "la FAA" })).toHaveAttribute(
      "href",
      "https://www.faa.gov",
    );
  });

  it("stays as it was in English", async () => {
    render(await BlogPostView({ slug: post.slug, locale: "en" }));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Night flying",
    );
    expect(screen.getByText("December 1, 2026")).toBeVisible();
    expect(screen.getByRole("link", { name: "the questions" })).toHaveAttribute(
      "href",
      "/practice/regulations",
    );
  });

  it("ends with one offer, after the site's own practice", async () => {
    render(await BlogPostView({ slug: post.slug, locale: "en" }));
    const offers = screen.getAllByRole("link", { name: /^view at/i });
    expect(offers).toHaveLength(1);
    expect(
      screen
        .getByRole("link", { name: "Full Practice Exam" })
        .compareDocumentPosition(offers[0]!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("sends a Spanish reader to the English when that is all there is", async () => {
    await expect(
      BlogPostView({ slug: "english-only", locale: "es" }),
    ).rejects.toThrow("redirect /blog/english-only");
    await expect(BlogPostView({ slug: "none", locale: "es" })).rejects.toThrow(
      "not found",
    );
  });

  it("names its other language only when it has one", async () => {
    const both = await blogPostMetadata(post.slug, "es");
    expect(both.title).toBe("Volar de noche");
    expect(both.alternates).toMatchObject({
      canonical: "/es/blog/night-flying",
      languages: { en: "/blog/night-flying", es: "/es/blog/night-flying" },
    });
    expect((await blogPostMetadata("english-only", "en")).alternates).toEqual({
      canonical: "/blog/english-only",
    });
  });
});

describe("the list", () => {
  it("holds only what is in its language", async () => {
    render(await BlogIndexView({ locale: "es" }));
    expect(
      screen.getAllByRole("link").map((link) => link.getAttribute("href")),
    ).toEqual(["/es/blog/night-flying"]);
  });

  it("is kept out of search while it is empty", async () => {
    listPosts.mockResolvedValue([englishOnly]);
    expect((await blogIndexMetadata("es")).robots).toMatchObject({
      index: false,
    });
    const english = await blogIndexMetadata("en");
    expect(english.robots).toBeUndefined();
    expect(english.alternates).toEqual({ canonical: "/blog" });
  });
});
