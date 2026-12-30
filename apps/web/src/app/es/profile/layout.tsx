import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Historial del operador",
  description:
    "Su historial de práctica de la Parte 107 y su precisión por tema.",
  robots: { index: false, follow: false },
};

export default function SpanishProfileLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
