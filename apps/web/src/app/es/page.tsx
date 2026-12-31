import type { Metadata } from "next";
import { translatedMetadata } from "@/lib/i18n/metadata";
import { HomeView } from "@/views/HomeView";

export const dynamic = "force-dynamic";

const title = "Part 107 en español: exámenes de práctica gratis";
const description =
  "Practique gratis y en español para el examen de piloto remoto de la FAA (Part 107): examen completo, preguntas por tema y respuestas explicadas. Sin crear una cuenta.";

export const metadata: Metadata = {
  ...translatedMetadata("es", "/", title, description),
  title: { absolute: title },
};

export default function SpanishHome() {
  return <HomeView locale="es" />;
}
