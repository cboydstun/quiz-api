import { notFound } from "next/navigation";

/**
 * Any Spanish address with no page. Without this they are all served the one
 * 404 rendered at build time, whose menu is in English, and the browser has to
 * throw that away and draw it again.
 */
export const dynamic = "force-dynamic";

export default function SpanishMissingPage() {
  notFound();
}
