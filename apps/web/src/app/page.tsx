import type { Metadata } from "next";
import { alternatesFor } from "@/lib/i18n/locale";
import { HomeView } from "@/views/HomeView";

/**
 * The figures below are read from the database rather than typed in. The
 * previous version hardcoded a bank size that its own comment admitted would
 * drift, plus a 98% pass rate and 10,000+ operators that nothing measured —
 * the app collects no pass data at all, so that one could not be made true.
 *
 * Rendered per request rather than prerendered at build: the content comes
 * from the database, and a build has no guaranteed
 * connection to it — Vercel builds and migrations are deliberately separate
 * steps here. Prerendering would bake whatever the build could reach, which on
 * a bad day is nothing, and serve it until the next deploy. The reads behind
 * this page are timeout-bounded and memoised for a minute, so per-request
 * rendering costs at most one query a minute per instance.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = { alternates: alternatesFor("/", "en") };

export default function Home() {
  return <HomeView locale="en" />;
}
