// src/components/Navbar.tsx

"use client";
import { useMemo, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { CombinedGraphQLErrors } from "@apollo/client";
import { useAuth } from "@/contexts/AuthContext";
import {
  currentTheme,
  setTheme,
  subscribeTheme,
  type Theme,
} from "@/lib/theme";
import type { Message } from "@/lib/i18n/translate";
import { switchLanguage } from "@/lib/i18n/locale";
import { useLocale } from "@/lib/i18n/use-locale";
import { MANAGEMENT_ROLES } from "@/types";
import {
  Alert,
  Logo,
  Navbar as DsNavbar,
  type NavLinkSpec,
} from "@/components/ds";

// Operational vocabulary from the design system: a quiz is a run, the admin
// area is Control, a user's page is their Record. The routes are unchanged.
// Only routes a signed-out visitor can actually use. /quiz serves an
// anonymous run and /leaderboard is public by design; /flash-cards still
// requires a token, so advertising it to someone signed out only produces a
// bounce to /login.
interface PageLink {
  href: string;
  label: Message;
}

const PUBLIC_LINKS: PageLink[] = [
  { href: "/", label: "Overview" },
  { href: "/quiz", label: "Evaluation" },
  { href: "/exam", label: "Exam" },
  { href: "/trail", label: "Trail" },
  { href: "/study-materials", label: "Study Materials" },
  { href: "/leaderboard", label: "Standings" },
];

export default function Navbar() {
  const [error, setError] = useState<string | null>(null);
  const { user, logout, loading } = useAuth();
  const theme = useSyncExternalStore<Theme>(
    subscribeTheme,
    currentTheme,
    () => "dark",
  );
  const router = useRouter();
  const pathname = usePathname();

  // Derived from context rather than mirrored into state — a second copy only
  // ever drifts.
  const isLoggedIn = !!user;
  const canAccessManagement = !!user && MANAGEMENT_ROLES.includes(user.role);

  const { locale, t, path } = useLocale();
  const links = useMemo<NavLinkSpec[]>(() => {
    const pages: PageLink[] = [...PUBLIC_LINKS];
    if (isLoggedIn) pages.push({ href: "/flash-cards", label: "Flash Cards" });
    if (canAccessManagement)
      pages.push({ href: "/management", label: "Control" });
    if (isLoggedIn) pages.push({ href: "/profile", label: "Record" });
    return pages.map(({ href, label }) => ({
      href: path(href),
      label: t(label),
    }));
  }, [isLoggedIn, canAccessManagement, path, t]);

  const handleAuthClick = async () => {
    try {
      if (isLoggedIn) {
        await logout();
        router.push("/");
      } else {
        router.push("/login");
      }
    } catch (err) {
      if (CombinedGraphQLErrors.is(err)) {
        console.error("Apollo Error:", err);
        setError(
          "An error occurred with the authentication service. Please try again later.",
        );
      } else {
        console.error("Unexpected Error:", err);
        setError("An unexpected error occurred. Please try again.");
      }
    }
  };

  if (loading) {
    return (
      <nav className="sticky top-0 z-30 border-b border-line-hairline bg-ink-900">
        <div className="mx-auto flex h-16 max-w-shell items-center px-4 sm:px-8">
          <Logo />
          <span className="sr-only">Loading</span>
        </div>
      </nav>
    );
  }

  return (
    <DsNavbar
      links={links}
      activeHref={pathname}
      language={{
        href: switchLanguage(pathname),
        code: locale === "es" ? "EN" : "ES",
        name: locale === "es" ? "English" : "Español",
        lang: locale === "es" ? "en" : "es",
      }}
      loggedIn={isLoggedIn}
      streakDays={user?.consecutiveLoginDays ?? 0}
      onAuthClick={handleAuthClick}
      theme={theme}
      onThemeClick={() => setTheme(theme === "dark" ? "light" : "dark")}
      banner={
        error ? (
          <Alert tone="abort" onDismiss={() => setError(null)}>
            {error}
          </Alert>
        ) : null
      }
    />
  );
}
