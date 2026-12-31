import type { Metadata } from "next";
import { translatedMetadata } from "@/lib/i18n/metadata";

export const metadata: Metadata = translatedMetadata(
  "es",
  "/trail",
  "La ruta: reto diario de la Part 107",
  "Una ruta al día, con los mismos ocho tramos para todos. Las preguntas de la Part 107 deciden si avanza: cada error cuesta batería, y en un tramo de peligro, también estructura.",
);

export default function SpanishTrailLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
