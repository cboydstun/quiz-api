import type { Metadata } from "next";
import { translatedMetadata } from "@/lib/i18n/metadata";

const title = "Simulacro de examen Part 107, completo y con reloj";
const description =
  "Examen de práctica Part 107 gratis y en español: 60 preguntas en 120 minutos, con la mezcla de temas de la FAA y cada error explicado. Sin cuenta.";

export const metadata: Metadata = translatedMetadata(
  "es",
  "/exam",
  title,
  description,
);

export default function SpanishExamLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
