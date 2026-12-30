import type { Metadata } from "next";
import { Suspense } from "react";
import { PageIntro } from "@/components/PageIntro";
import { FLASH_CARDS_INTRO } from "@/lib/quiz-intro";
import { linkPreview } from "@/lib/i18n/metadata";
import { alternatesFor } from "@/lib/i18n/locale";

/**
 * The page itself is a client component and cannot export metadata, so the
 * segment layout carries it. Without this every route inherited the root
 * title and appeared identically in search results.
 */
export const metadata: Metadata = {
  title: "Part 107 Flash Cards",
  description:
    "Free Part 107 flash cards for the FAA drone license test. The whole question bank by topic, each with its answer explained. No account required.",
  alternates: alternatesFor("/flash-cards", "en"),
  ...linkPreview({
    title: "Part 107 Flash Cards",
    description:
      "Free Part 107 flash cards for the FAA drone license test. The whole question bank by topic, each with its answer explained. No account required.",
    url: "/flash-cards",
  }),
};

export default function FlashCardsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // The page reads its address, as /quiz does, so the boundary is required.
  return (
    <Suspense
      fallback={<PageIntro {...FLASH_CARDS_INTRO} loading="Loading deck" />}
    >
      {children}
    </Suspense>
  );
}
