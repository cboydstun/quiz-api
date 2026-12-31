import type { Metadata } from "next";
import { translatedMetadata } from "@/lib/i18n/metadata";

export const metadata: Metadata = translatedMetadata(
  "es",
  "/register",
  "Crear cuenta",
  "Cree una cuenta gratis para guardar sus prácticas de la Parte 107, ver su precisión por tema y aparecer en las posiciones.",
);

export default function SpanishRegisterLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
