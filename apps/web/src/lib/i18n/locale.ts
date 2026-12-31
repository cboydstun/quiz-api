/**
 * Languages. English pages keep their addresses and Spanish ones sit under
 * `/es`, so the address alone says which it is: nothing is stored, and search
 * engines see each language as its own page.
 */
export type Locale = "en" | "es";

/** The pages that exist in Spanish. Links to any other go to the English one. */
const TRANSLATED = [
  "/",
  "/quiz",
  "/exam",
  "/practice",
  "/practice-test",
  "/blog",
  "/trail",
  "/study-materials",
  "/flash-cards",
  "/leaderboard",
  "/login",
  "/register",
  "/profile",
];

export function localeOf(pathname: string): Locale {
  return pathname === "/es" || pathname.startsWith("/es/") ? "es" : "en";
}

const isTranslated = (path: string) =>
  TRANSLATED.includes(path) || /^\/(practice|share|blog)\//.test(path);

/** An English address, as this language's version of it if there is one. */
export function localePath(href: string, locale: Locale): string {
  const path = href.split(/[?#]/)[0]!;
  if (locale === "en" || !isTranslated(path)) return href;
  return `/es${href}`.replace(/^\/es\/(?=$|[?#])/, "/es");
}

/** The same page in the other language, or that language's home page. */
export function switchLanguage(pathname: string): string {
  if (localeOf(pathname) === "es") return pathname.slice("/es".length) || "/";
  return localePath(isTranslated(pathname) ? pathname : "/", "es");
}

/** `alternates` for a page's metadata: tells crawlers the two are one page. */
export function alternatesFor(path: string, locale: Locale) {
  return {
    canonical: localePath(path, locale),
    languages: {
      en: path,
      es: localePath(path, "es"),
      "x-default": path,
    },
  };
}

const LAST_KEY = "language";

/** English pages people pass through from either language. */
const PASSING = ["/login", "/register", "/profile"];

/**
 * Notes which language this tab is reading in. Pages with no Spanish version
 * link to the English sign-in page, and Google returns everybody to it, so
 * being on one of those says nothing about what the visitor wants.
 */
export function rememberLocale(pathname: string): void {
  const locale = localeOf(pathname);
  if (
    locale === "en" &&
    (!isTranslated(pathname) || PASSING.includes(pathname))
  )
    return;
  chooseLocale(locale);
}

/** For the language button, which leaves no doubt. */
export function chooseLocale(locale: Locale): void {
  try {
    sessionStorage.setItem(LAST_KEY, locale);
  } catch {
    // Storage is blocked: they get the English page.
  }
}

/** An address in the language this tab was last reading in. */
export function returnPath(href: string): string {
  try {
    return localePath(
      href,
      sessionStorage.getItem(LAST_KEY) === "es" ? "es" : "en",
    );
  } catch {
    return href;
  }
}
