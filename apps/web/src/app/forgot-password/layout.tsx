import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Reset Password",
  description: "Get a link to set a new Drone Pilot Quiz password.",
  robots: { index: false, follow: false },
};

export default function ForgotPasswordLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
