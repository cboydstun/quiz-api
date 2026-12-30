import type { Metadata } from "next";
import { Suspense } from "react";
import { Spinner } from "@/components/ds";
import { alternatesFor } from "@/lib/i18n/locale";

const title = "Práctica Part 107 en español";
const description =
  "Practique para el examen Part 107 de la FAA en español: preguntas al azar, con o sin reloj, calificadas al instante y explicadas. Sin crear una cuenta.";

export const metadata: Metadata = {
  title,
  description,
  alternates: alternatesFor("/quiz", "es"),
  openGraph: { title, description, url: "/es/quiz", locale: "es_US" },
};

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
