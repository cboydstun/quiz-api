import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/site";
import { alternatesFor, localePath } from "./locale";

/**
 * Metadata for a Spanish page. Next replaces the root layout's `openGraph` and
 * `twitter` whole rather than merging them, so everything they held is here.
 */
export function spanishMetadata(
  path: string,
  title: string,
  description: string,
): Metadata {
  return {
    title,
    description,
    alternates: alternatesFor(path, "es"),
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      locale: "es_US",
      title,
      description,
      url: localePath(path, "es"),
      images: [{ url: "/opengraph-image", width: 1200, height: 630 }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["/opengraph-image"],
    },
  };
}
