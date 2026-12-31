import type { Metadata } from "next";
import { translatedMetadata } from "@/lib/i18n/metadata";

export const metadata: Metadata = translatedMetadata(
  "es",
  "/leaderboard",
  "Posiciones",
  "Los mejores operadores por puntaje en las preguntas de la Parte 107: histórico, del mes, de la semana y de hoy.",
);

export default function SpanishLeaderboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
