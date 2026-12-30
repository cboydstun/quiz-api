import type { Metadata } from "next";
import { STASH_RESET_TOKEN } from "@/lib/reset-token";

export const metadata: Metadata = {
  title: "Choose a New Password",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function ResetPasswordLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      {/* In the HTML, so that it runs before any analytics script loads. */}
      <script dangerouslySetInnerHTML={{ __html: STASH_RESET_TOKEN }} />
      {children}
    </>
  );
}
