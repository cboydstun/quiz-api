import type { Metadata } from "next";
import { STASH_GOOGLE_RETURN } from "@/lib/google-state";

/**
 * The page itself is a client component and cannot export metadata, so the
 * segment layout carries it. Without this every route inherited the root
 * title and appeared identically in search results.
 */
export const metadata: Metadata = {
  title: "Sign In",
  description: "Sign in to your Drone Pilot Quiz account.",
  robots: { index: false, follow: false },
};

export default function LoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: STASH_GOOGLE_RETURN }} />
      {children}
    </>
  );
}
