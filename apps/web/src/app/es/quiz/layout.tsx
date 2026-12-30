import type { Metadata } from "next";
import { Suspense } from "react";
import { Spinner } from "@/components/ds";
import { spanishMetadata } from "@/lib/i18n/metadata";

const title = "Práctica Part 107 en español";
const description =
  "Practique para el examen Part 107 de la FAA en español: preguntas al azar, con o sin reloj, calificadas al instante y explicadas. Sin crear una cuenta.";

export const metadata: Metadata = spanishMetadata("/quiz", title, description);

/** The boundary is required, as in `/quiz`: the page reads the address. */
export default function SpanishQuizLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<Spinner label="Cargando preguntas" />}>
      {children}
    </Suspense>
  );
}
