import type { Metadata } from "next";
import { translatedMetadata } from "@/lib/i18n/metadata";
import { PracticeIndexView } from "@/views/PracticeIndexView";

export const dynamic = "force-dynamic";

const title = "Preguntas de práctica Part 107 por tema";
const description =
  "Preguntas de práctica de la Part 107 en español, por tema: reglamento, espacio aéreo, meteorología y más. Con la respuesta correcta y una explicación.";

export const metadata: Metadata = translatedMetadata(
  "es",
  "/practice",
  title,
  description,
);

export default function SpanishPracticeIndexPage() {
  return <PracticeIndexView locale="es" />;
}
