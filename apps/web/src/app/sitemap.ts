import type { MetadataRoute } from "next";
import { countByDomain } from "@/lib/server/bank";
import { listPosts } from "@/lib/server/blog";
import { inLocale } from "@/lib/blog";
import {
  languagesOf,
  localePath,
  otherLocales,
  type Locale,
} from "@/lib/i18n/locale";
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
    {
      url: `${origin}/practice-test`,
      changeFrequency: "monthly",
      priority: 0.9,
    },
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

  // Each page beside its other languages, as search engines want it.
  const translated = [
    "/",
    "/quiz",
    "/exam",
    "/flash-cards",
    "/practice",
    "/practice-test",
    "/trail",
    "/leaderboard",
    "/study-materials",
    "/register",
    ...practice,
  ];

  const languages = (path: string) =>
    Object.fromEntries(
      Object.entries(languagesOf(path)).map(([lang, href]) => [
        lang,
        origin + href,
      ]),
    );

  const spanishPosts = posts.filter((post) => inLocale(post, "es"));
  const blog = (locale: Locale): MetadataRoute.Sitemap => {
    const listed = locale === "es" ? spanishPosts : posts;
    if (!listed[0]) return [];
    const entry = (path: string, bilingual: boolean) => ({
      url: `${origin}${localePath(path, locale)}`,
      priority: 0.7,
      ...(bilingual && {
        alternates: {
          languages: languages(path),
        },
      }),
    });
    return [
      {
        ...entry("/blog", spanishPosts.length > 0),
        lastModified: listed[0].publishAt,
        changeFrequency: "weekly",
      },
      ...listed.map((post) => ({
        ...entry(`/blog/${post.slug}`, spanishPosts.includes(post)),
        lastModified:
          post.updatedAt > post.publishAt ? post.updatedAt : post.publishAt,
      })),
    ];
  };

  return [
    ...staticRoutes,
    ...blog("en"),
    ...blog("es"),
    ...otherLocales("en").flatMap((locale) =>
      translated.map((path) => ({
        url: `${origin}${localePath(path, locale)}`,
        changeFrequency: "weekly" as const,
        priority: 0.8,
        alternates: { languages: languages(path) },
      })),
    ),
    ...practice.map((path) => ({
      url: `${origin}${path}`,
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
  ];
}
