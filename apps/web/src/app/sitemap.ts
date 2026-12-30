import type { MetadataRoute } from "next";
import { countByDomain } from "@/lib/server/bank";
import { listPosts } from "@/lib/server/blog";
import { localePath } from "@/lib/i18n/locale";
import { hasLiveOffers } from "@/lib/offers";
import {
  domainSlug,
  practicePages,
  practicePath,
  siteOrigin,
} from "@/lib/site";

/**
 * There was no sitemap, so the only two indexable routes had to be discovered
 * by chance and the study pages would not have been discovered at all.
 *
 * Signed-in routes are left out deliberately: /quiz is here because an
 * anonymous visitor can now play a run on it, but /profile and /management
 * render nothing for a crawler and /login is not a destination.
 *
 * An unreadable bank fails the request. A crawler retries a failed sitemap and
 * keeps the previous one; a successful one with the study pages missing tells
 * it they are gone.
 */
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = siteOrigin();
  const [counts, posts] = await Promise.all([countByDomain(), listPosts()]);
  const practice = Object.entries(counts)
    .sort()
    .flatMap(([domain, total]) =>
      Array.from({ length: practicePages(total) }, (_, i) =>
        practicePath(domainSlug(domain), i + 1),
      ),
    );

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${origin}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${origin}/quiz`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${origin}/exam`, changeFrequency: "weekly", priority: 0.9 },
    // Daily, genuinely: the route is replotted at 00:00 UTC.
    { url: `${origin}/trail`, changeFrequency: "daily", priority: 0.9 },
    { url: `${origin}/flash-cards`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${origin}/practice`, changeFrequency: "weekly", priority: 0.9 },
    {
      url: `${origin}/study-materials`,
      changeFrequency: "monthly",
      priority: 0.7,
    },
    ...(hasLiveOffers()
      ? [
          {
            url: `${origin}/gear`,
            changeFrequency: "monthly" as const,
            priority: 0.5,
          },
        ]
      : []),
    { url: `${origin}/leaderboard`, changeFrequency: "daily", priority: 0.5 },
    { url: `${origin}/register`, changeFrequency: "yearly", priority: 0.4 },
    {
      url: `${origin}/privacy-policy`,
      changeFrequency: "yearly",
      priority: 0.2,
    },
    {
      url: `${origin}/terms-of-service`,
      changeFrequency: "yearly",
      priority: 0.2,
    },
  ];

  // Each Spanish page beside its English one, as search engines want it.
  const translated = [
    "/",
    "/quiz",
    "/exam",
    "/flash-cards",
    "/practice",
    "/trail",
    "/leaderboard",
    "/study-materials",
    "/register",
    ...practice,
  ];

  return [
    ...staticRoutes,
    ...(posts[0]
      ? [
          {
            url: `${origin}/blog`,
            lastModified: posts[0].publishAt,
            changeFrequency: "weekly" as const,
            priority: 0.7,
          },
        ]
      : []),
    ...posts.map((post) => ({
      url: `${origin}/blog/${post.slug}`,
      lastModified:
        post.updatedAt > post.publishAt ? post.updatedAt : post.publishAt,
      priority: 0.7,
    })),
    ...translated.map((path) => ({
      url: `${origin}${localePath(path, "es")}`,
      changeFrequency: "weekly" as const,
      priority: 0.8,
      alternates: {
        languages: {
          en: `${origin}${path}`,
          es: `${origin}${localePath(path, "es")}`,
        },
      },
    })),
    ...practice.map((path) => ({
      url: `${origin}${path}`,
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
  ];
}
