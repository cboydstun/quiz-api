import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Entrar",
  description: "Entre en su cuenta de Drone Pilot Quiz.",
  robots: { index: false, follow: false },
};

export default function SpanishLoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
