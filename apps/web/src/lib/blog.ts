import type { Metadata } from "next";
import { linkPreview } from "@/lib/i18n/metadata";

/** UTC, so that the server and every browser print the same day. */
export function formatPostDate(date: Date): string {
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function blogMetadata(
  path: string,
  title: string,
  description: string,
): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    ...linkPreview({ title, description, url: path }),
  };
}
