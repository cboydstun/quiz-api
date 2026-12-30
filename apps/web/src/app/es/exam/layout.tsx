import type { Metadata } from "next";
import { alternatesFor } from "@/lib/i18n/locale";

const title = "Examen de práctica Part 107 completo";
const description =
  "Examen de práctica Part 107 gratis y en español: 60 preguntas en 120 minutos, con la mezcla de temas de la FAA y cada error explicado. Sin cuenta.";

export const metadata: Metadata = {
  title,
  description,
  alternates: alternatesFor("/exam", "es"),
  openGraph: { title, description, url: "/es/exam", locale: "es_US" },
};

export default function SpanishExamLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
