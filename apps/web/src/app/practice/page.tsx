import type { Metadata } from "next";
import { linkPreview } from "@/lib/i18n/metadata";
import { alternatesFor } from "@/lib/i18n/locale";
import { PracticeIndexView } from "@/views/PracticeIndexView";

/**
 * The index of the study pages, and the only route that links to all of them.
 *
 * Server-rendered on purpose. Every other content surface in this app is a
 * client component that fetches through Apollo, which means a crawler receives
 * an empty shell — 196 questions, their answers and their explanations existed
 * in the database and appeared in no HTML anywhere.
 *
 * Rendered per request rather than prerendered at build: the content comes
 * from the database, and a build has no guaranteed
 * connection to it — Vercel builds and migrations are deliberately separate
 * steps here. Prerendering would bake whatever the build could reach, which on
 * a bad day is nothing, and serve it until the next deploy. The reads behind
 * this page are timeout-bounded and memoised for a minute, so per-request
 * rendering costs at most one query a minute per instance.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Part 107 Practice Questions by Knowledge Area",
  description:
    "Free Part 107 practice questions grouped by the twelve FAA knowledge " +
    "areas — regulations, airspace, weather, loading and performance, and " +
    "the rest. Every question with its answer and an explanation.",
  alternates: alternatesFor("/practice", "en"),
  ...linkPreview({
    title: "Part 107 Practice Questions by Knowledge Area",
    description:
      "Free Part 107 practice questions grouped by the twelve FAA knowledge " +
      "areas, each with its answer explained.",
    url: "/practice",
  }),
};

export default function PracticeIndexPage() {
  return <PracticeIndexView locale="en" />;
}
