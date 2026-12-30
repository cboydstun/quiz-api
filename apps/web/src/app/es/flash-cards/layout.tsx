import type { Metadata } from "next";
import { spanishMetadata } from "@/lib/i18n/metadata";

export const metadata: Metadata = spanishMetadata(
  "/flash-cards",
  "Tarjetas de estudio",
  "Repase las preguntas de la Parte 107 con tarjetas de estudio en español, por tema.",
);

export default function SpanishFlashCardsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
