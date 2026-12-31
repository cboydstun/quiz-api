// src/components/Navbar.tsx

"use client";
import {
  useMemo,
  useState,
  useSyncExternalStore,
  type MouseEvent,
} from "react";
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
import {
  chooseLocale,
  LOCALES,
  otherLocales,
  switchLanguage,
  type Locale,
} from "@/lib/i18n/locale";
import { useLocale } from "@/lib/i18n/use-locale";
import ConfirmDialog from "@/components/ConfirmDialog";
import { isRunActive } from "@/lib/active-run";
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
// anonymous run and /leaderboard is public by design.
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
  { href: "/flash-cards", label: "Flash Cards" },
  { href: "/leaderboard", label: "Standings" },
];

export default function Navbar() {
  const [error, setError] = useState<string | null>(null);
  /** The language asked for in the middle of a run. */
  const [confirming, setConfirming] = useState<Locale | null>(null);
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
    if (canAccessManagement)
      pages.push({ href: "/management", label: "Control" });
    if (isLoggedIn) pages.push({ href: "/profile", label: "Record" });
    return pages.map(({ href, label }) => ({
      href: path(href),
      label: t(label),
    }));
  }, [isLoggedIn, canAccessManagement, path, t]);

  // At click time: reading the query during render would make every static
  // page wait for the browser.
  const goToLanguage = (to: Locale) => {
    chooseLocale(to);
    router.push(switchLanguage(pathname, to) + window.location.search);
  };
  const handleLanguageClick = (event: MouseEvent, to: Locale) => {
    // Leave a new tab or window to the browser.
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    if (isRunActive()) setConfirming(to);
    else goToLanguage(to);
  };

  const handleAuthClick = async () => {
    try {
      if (isLoggedIn) {
        await logout();
        router.push(path("/"));
      } else {
        router.push(path("/login"));
      }
    } catch (err) {
      if (CombinedGraphQLErrors.is(err)) {
        console.error("Apollo Error:", err);
        setError(
          t(
            "An error occurred with the authentication service. Please try again later.",
          ),
        );
      } else {
        console.error("Unexpected Error:", err);
        setError(t("An unexpected error occurred. Please try again."));
      }
    }
  };

  if (loading) {
    return (
      <nav className="sticky top-0 z-30 border-b border-line-hairline bg-ink-900 print:hidden">
        <div className="mx-auto flex h-16 max-w-shell items-center px-4 sm:px-8">
          <Logo />
          <span className="sr-only">{t("Loading")}</span>
        </div>
      </nav>
    );
  }

  return (
    <DsNavbar
      links={links}
      activeHref={pathname}
      languages={otherLocales(locale).map((to) => ({
        href: switchLanguage(pathname, to),
        onClick: (event) => handleLanguageClick(event, to),
        code: LOCALES[to].code,
        name: LOCALES[to].name,
        lang: LOCALES[to].lang,
      }))}
      loggedIn={isLoggedIn}
      streakDays={user?.consecutiveLoginDays ?? 0}
      onAuthClick={handleAuthClick}
      theme={theme}
      onThemeClick={() => setTheme(theme === "dark" ? "light" : "dark")}
      banner={
        confirming ? (
          <ConfirmDialog
            title={t("Change language during this run?")}
            message={t(
              locale !== "en"
                ? "Your run will be waiting: press Resume there. To read one question in English, use the button under its answers."
                : "Your run will be waiting: press Resume there.",
            )}
            confirmLabel={t("Change Language")}
            cancelLabel={t("Cancel")}
            onCancel={() => setConfirming(null)}
            onConfirm={() => {
              setConfirming(null);
              goToLanguage(confirming);
            }}
          />
        ) : error ? (
          <Alert tone="abort" onDismiss={() => setError(null)}>
            {error}
          </Alert>
        ) : null
      }
    />
  );
}
