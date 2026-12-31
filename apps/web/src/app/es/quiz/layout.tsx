import type { Metadata } from "next";
import { Suspense } from "react";
import { PageIntro } from "@/components/PageIntro";
import { QUIZ_INTRO } from "@/lib/quiz-intro";
import { translatedMetadata } from "@/lib/i18n/metadata";

const title = "Quiz Part 107 en español: práctica con reloj";
const description =
  "Practique para el examen Part 107 de la FAA en español: preguntas al azar, con o sin reloj, calificadas al instante y explicadas. Sin crear una cuenta.";

export const metadata: Metadata = translatedMetadata(
  "es",
  "/quiz",
  title,
  description,
);

/** The boundary is required, as in `/quiz`: the page reads the address. */
export default function SpanishQuizLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<PageIntro {...QUIZ_INTRO} loading="Loading bank" />}>
      {children}
    </Suspense>
  );
}
