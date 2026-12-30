import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/site";
import { alternatesFor, localePath, type Locale } from "./locale";

/**
 * How a page looks when its link is shared. Every page that sets either half
 * has to come through here: Next replaces the root layout's `openGraph` and
 * `twitter` whole rather than merging them, so a page that sets only a title
 * loses the picture and keeps the home page's title on X.
 */
export function linkPreview({
  title,
  description,
  url,
  type = "website",
  locale = "en",
}: {
  title: string;
  description: string;
  url: string;
  type?: "website" | "article";
  locale?: Locale;
}): Pick<Metadata, "openGraph" | "twitter"> {
  const picture = locale === "es" ? "/es/opengraph-image" : "/opengraph-image";
  return {
    openGraph: {
      type,
      siteName: SITE_NAME,
      locale: locale === "es" ? "es_US" : "en_US",
      title,
      description,
      url,
      images: [{ url: picture, width: 1200, height: 630 }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [picture],
    },
  };
}

/** Metadata for a Spanish page. */
export function spanishMetadata(
  path: string,
  title: string,
  description: string,
): Metadata {
  return {
    title,
    description,
    alternates: alternatesFor(path, "es"),
    ...linkPreview({
      title,
      description,
      url: localePath(path, "es"),
      locale: "es",
    }),
  };
}
