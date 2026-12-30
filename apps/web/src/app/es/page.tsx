import type { Metadata } from "next";
import { alternatesFor } from "@/lib/i18n/locale";
import { HomeView } from "@/views/HomeView";

export const dynamic = "force-dynamic";

const title = "Examen de práctica Part 107 en español, gratis";
const description =
  "Practique gratis y en español para el examen de piloto remoto de la FAA (Part 107): examen completo, preguntas por tema y respuestas explicadas. Sin crear una cuenta.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: alternatesFor("/", "es"),
  openGraph: { title, description, url: "/es", locale: "es_US" },
};

export default function SpanishHome() {
  return <HomeView locale="es" />;
}
