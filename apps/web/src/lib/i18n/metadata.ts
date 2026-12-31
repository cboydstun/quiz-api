import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/site";
import { alternatesFor, LOCALES, localePath, type Locale } from "./locale";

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
  const picture =
    locale === "en" ? "/opengraph-image" : `/${locale}/opengraph-image`;
  return {
    openGraph: {
      type,
      siteName: SITE_NAME,
      locale: LOCALES[locale].ogLocale,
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

/** About what a search result shows before it cuts a title short. */
const TITLE_ROOM = 60;

/**
 * A page's title, which the root layout ends with the site's name. That ending is
 * left off a title it would push past what a search result has room for.
 */
export function pageTitle(title: string): NonNullable<Metadata["title"]> {
  return `${title} · ${SITE_NAME}`.length > TITLE_ROOM
    ? { absolute: title }
    : title;
}

/** Metadata for a page in a language other than English. */
export function translatedMetadata(
  locale: Exclude<Locale, "en">,
  path: string,
  title: string,
  description: string,
): Metadata {
  return {
    title: pageTitle(title),
    description,
    alternates: alternatesFor(path, locale),
    ...linkPreview({
      title,
      description,
      url: localePath(path, locale),
      locale,
    }),
  };
}
