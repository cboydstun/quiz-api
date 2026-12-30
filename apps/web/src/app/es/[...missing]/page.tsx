import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { translator } from "@/lib/i18n/translate";

/**
 * Any Spanish address with no page. Without this they are all served the one
 * 404 rendered at build time, whose menu is in English, and the browser has to
 * throw that away and draw it again.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: translator("es")("Page Not Found"),
};

export default function SpanishMissingPage() {
  notFound();
}
