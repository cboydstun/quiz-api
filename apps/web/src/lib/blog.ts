import type { Metadata } from "next";
import {
  alternatesFor,
  LOCALES,
  localePath,
  type Locale,
} from "@/lib/i18n/locale";
import { linkPreview, pageTitle } from "@/lib/i18n/metadata";

/** UTC, so that the server and every browser print the same day. */
export function formatPostDate(date: Date, locale: Locale = "en"): string {
  return date.toLocaleDateString(LOCALES[locale].dates, {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

/**
 * A post's title, description and text in one language, or null when it has not
 * been translated. The three are written together or not at all.
 */
export function inLocale<
  T extends {
    title: string;
    description: string;
    titleEs: string | null;
    descriptionEs: string | null;
    body?: string;
    bodyEs?: string | null;
  },
>(post: T, locale: Locale) {
  if (locale === "en")
    return {
      title: post.title,
      description: post.description,
      body: post.body ?? "",
    };
  if (locale !== "es" || !post.titleEs || !post.descriptionEs) return null;
  return {
    title: post.titleEs,
    description: post.descriptionEs,
    body: post.bodyEs ?? "",
  };
}

export function blogMetadata({
  path,
  title,
  description,
  locale,
  bilingual,
}: {
  path: string;
  title: string;
  description: string;
  locale: Locale;
  /** Whether the page exists in both languages. If not, none is announced. */
  bilingual: boolean;
}): Metadata {
  const url = localePath(path, locale);
  return {
    title: pageTitle(title),
    description,
    alternates: bilingual ? alternatesFor(path, locale) : { canonical: url },
    ...linkPreview({ title, description, url, locale }),
  };
}
