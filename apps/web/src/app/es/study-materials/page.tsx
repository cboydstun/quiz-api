import type { Metadata } from "next";
import { translatedMetadata } from "@/lib/i18n/metadata";
import { StudyMaterialsView } from "@/views/StudyMaterialsView";

export const metadata: Metadata = translatedMetadata(
  "es",
  "/study-materials",
  "Material de estudio Part 107",
  "La guía de estudio de la FAA para pilotos remotos, los documentos vigentes que la completan y el formato actual del examen Part 107, explicados en español.",
);

export default function SpanishStudyMaterialsPage() {
  return <StudyMaterialsView locale="es" />;
}
