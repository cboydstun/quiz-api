import type { Metadata } from "next";
import { Suspense } from "react";
import { PageIntro } from "@/components/PageIntro";
import { FLASH_CARDS_INTRO } from "@/lib/quiz-intro";
import { translatedMetadata } from "@/lib/i18n/metadata";

export const metadata: Metadata = translatedMetadata(
  "es",
  "/flash-cards",
  "Tarjetas de estudio Part 107",
  "Repase las preguntas de la Parte 107 con tarjetas de estudio en español, por tema y con la respuesta explicada. Gratis y sin crear una cuenta.",
);

export default function SpanishFlashCardsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={<PageIntro {...FLASH_CARDS_INTRO} loading="Loading deck" />}
    >
      {children}
    </Suspense>
  );
}
