import { describe, expect, it, vi, beforeEach } from "vitest";

const countByDomain = vi.fn();
vi.mock("@/lib/server/bank", () => ({
  countByDomain: () => countByDomain(),
}));

vi.mock("@/lib/site", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/site")>();
  return { ...actual, siteOrigin: () => "https://example.test" };
});

const hasLiveOffers = vi.fn();
vi.mock("@/lib/offers", () => ({ hasLiveOffers: () => hasLiveOffers() }));

import robots from "./robots";
vi.mock("@/lib/server/blog", () => ({
  listPosts: async () => [
    {
      slug: "remote-id-basics",
      titleEs: null,
      descriptionEs: null,
      publishAt: new Date("2026-12-01T14:00:00Z"),
      updatedAt: new Date("2026-12-02T14:00:00Z"),
    },
    {
      slug: "in-both",
      titleEs: "En los dos",
      descriptionEs: "Sobre esto",
      publishAt: new Date("2026-11-01T14:00:00Z"),
      updatedAt: new Date("2026-11-02T14:00:00Z"),
    },
  ],
}));

import sitemap from "./sitemap";

/**
 * Neither file had a test. A regression that indexed /management, or dropped
 * the study pages out of the sitemap, would have shipped in silence — and the
 * whole point of the practice pages is that a crawler can find them.
 */
describe("robots.txt", () => {
  it("keeps signed-in surfaces and the API out of the index", () => {
    const rules = robots().rules;
    const disallow = Array.isArray(rules) ? [] : (rules.disallow as string[]);

    expect(disallow).toContain("/management");
    expect(disallow).toContain("/profile");
    expect(disallow).toContain("/v1/graphql");
  });

  it("leaves the public content crawlable", () => {
    const rules = robots().rules;
    const disallow = Array.isArray(rules) ? [] : (rules.disallow as string[]);

    // These are the routes that exist to be found.
    for (const route of ["/", "/quiz", "/practice", "/study-materials"]) {
      expect(disallow).not.toContain(route);
    }
  });

  it("points at an absolute sitemap URL", () => {
    expect(robots().sitemap).toBe("https://example.test/sitemap.xml");
  });
});

describe("sitemap.xml", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    countByDomain.mockResolvedValue({
      Regulations: 101,
      "Airspace classification": 100,
    });
  });

  it("lists a page per knowledge area, slugged", async () => {
    const urls = (await sitemap()).map((entry) => entry.url);

    expect(urls).toContain("https://example.test/practice/regulations");
    expect(urls).toContain(
      "https://example.test/practice/airspace-classification",
    );
  });

  it("lists every page of a topic, in every language", async () => {
    const urls = (await sitemap()).map((entry) => entry.url);
    const pagesOf = (slug: string) =>
      urls.filter((url) => url.includes(`/practice/${slug}`)).sort();

    expect(pagesOf("regulations")).toEqual([
      "https://example.test/es/practice/regulations",
      "https://example.test/es/practice/regulations/2",
      "https://example.test/practice/regulations",
      "https://example.test/practice/regulations/2",
      "https://example.test/zh/practice/regulations",
      "https://example.test/zh/practice/regulations/2",
    ]);
    // Exactly a hundred fills one page: a second would be a 404.
    expect(pagesOf("airspace-classification")).toHaveLength(3);
  });

  it("includes the routes an anonymous visitor can actually use", async () => {
    const urls = (await sitemap()).map((entry) => entry.url);

    for (const route of [
      "/",
      "/quiz",
      "/practice",
      "/practice-test",
      "/es/practice-test",
      "/zh/practice-test",
      "/leaderboard",
    ]) {
      expect(urls).toContain(`https://example.test${route}`);
    }
  });

  /**
   * A sitemap that advertises a page a crawler is told not to fetch is a
   * contradiction, and Search Console reports it as one.
   */
  it("never lists a route that robots.txt disallows", async () => {
    const urls = (await sitemap()).map((entry) => entry.url);
    const rules = robots().rules;
    const disallow = Array.isArray(rules) ? [] : (rules.disallow as string[]);

    for (const blocked of disallow) {
      expect(urls).not.toContain(`https://example.test${blocked}`);
    }
  });

  it("fails rather than publish a sitemap missing the study pages", async () => {
    countByDomain.mockRejectedValue(new Error("unavailable"));

    await expect(sitemap()).rejects.toThrow("unavailable");
  });

  it("lists the gear page only while it has something on it", async () => {
    const gear = "https://example.test/gear";
    hasLiveOffers.mockReturnValue(false);
    expect((await sitemap()).map((entry) => entry.url)).not.toContain(gear);

    hasLiveOffers.mockReturnValue(true);
    expect((await sitemap()).map((entry) => entry.url)).toContain(gear);
  });
});

it("lists the blog once there is a post on it", async () => {
  const entries = await sitemap();
  const urls = entries.map(({ url }) => new URL(url).pathname);
  expect(urls).toContain("/blog");
  expect(urls).toContain("/blog/remote-id-basics");
  expect(urls).toContain("/es/blog");
  expect(urls).toContain("/es/blog/in-both");
  expect(urls).not.toContain("/es/blog/remote-id-basics");
  expect(urls).not.toContain("/zh/blog");
  expect(
    entries.find(({ url }) => url.endsWith("/zh/exam"))?.alternates?.languages,
  ).toEqual({
    en: "https://example.test/exam",
    es: "https://example.test/es/exam",
    "zh-Hans": "https://example.test/zh/exam",
  });
});
