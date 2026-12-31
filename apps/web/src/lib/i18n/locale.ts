/**
 * Languages. English pages keep their addresses, Spanish ones sit under `/es` and
 * Chinese ones under `/zh`, so the address alone says which it is: nothing is
 * stored, and search engines see each language as its own page.
 */
export type Locale = "en" | "es" | "zh";

interface Language {
  /** What it calls itself. */
  name: string;
  /** For the button in the bar. */
  code: string;
  /** For `lang` and `hreflang`. The locale itself is only for addresses. */
  lang: string;
  dates: string;
  ogLocale: string;
}

export const LOCALES: Record<Locale, Language> = {
  en: {
    name: "English",
    code: "EN",
    lang: "en",
    dates: "en-US",
    ogLocale: "en_US",
  },
  es: {
    name: "Español",
    code: "ES",
    lang: "es",
    dates: "es-US",
    ogLocale: "es_US",
  },
  zh: {
    name: "简体中文",
    code: "中文",
    lang: "zh-Hans",
    dates: "zh-CN",
    ogLocale: "zh_CN",
  },
};

const ALL = Object.keys(LOCALES) as Locale[];

/** Every language but this one. */
export const otherLocales = (locale: Locale): Locale[] =>
  ALL.filter((other) => other !== locale);

/** The pages that exist in every language. Links to any other go to English. */
const TRANSLATED = [
  "/",
  "/quiz",
  "/exam",
  "/practice",
  "/practice-test",
  "/trail",
  "/study-materials",
  "/flash-cards",
  "/leaderboard",
  "/login",
  "/register",
  "/profile",
];

export function localeOf(pathname: string): Locale {
  const first = pathname.split("/")[1];
  return first === "es" || first === "zh" ? first : "en";
}

/** Posts are written in English and Spanish only. */
const isTranslated = (path: string, locale: Locale) =>
  locale === "en" ||
  TRANSLATED.includes(path) ||
  /^\/(practice|share)\//.test(path) ||
  (locale === "es" && /^\/blog(\/|$)/.test(path));

/** An English address, as this language's version of it if there is one. */
export function localePath(href: string, locale: Locale): string {
  const path = href.split(/[?#]/)[0]!;
  if (locale === "en" || !isTranslated(path, locale)) return href;
  return `/${locale}${href.replace(/^\/(?=$|[?#])/, "")}`;
}

/** The same page in another language, or that language's home page. */
export function switchLanguage(pathname: string, to: Locale): string {
  const from = localeOf(pathname);
  const path =
    from === "en" ? pathname : pathname.slice(`/${from}`.length) || "/";
  return localePath(isTranslated(path, to) ? path : "/", to);
}

/** `alternates` for a page's metadata: tells crawlers they are all one page. */
export function alternatesFor(path: string, locale: Locale) {
  return {
    canonical: localePath(path, locale),
    languages: { ...languagesOf(path), "x-default": path },
  };
}

/** The page's address in each language it exists in, by `hreflang`. */
export function languagesOf(path: string): Record<string, string> {
  return Object.fromEntries(
    ALL.filter((locale) => isTranslated(path, locale)).map((locale) => [
      LOCALES[locale].lang,
      localePath(path, locale),
    ]),
  );
}

const LAST_KEY = "language";

/** English pages people pass through from any language. */
const PASSING = ["/login", "/register", "/profile"];

/** The language this tab was last reading in. */
function lastLocale(): Locale {
  try {
    const last = sessionStorage.getItem(LAST_KEY);
    return last === "es" || last === "zh" ? last : "en";
  } catch {
    return "en";
  }
}

/**
 * Notes which language this tab is reading in. Pages with no version in the
 * visitor's language link to the English sign-in page, and Google returns
 * everybody to it, so being on one of those says nothing about what they want.
 */
export function rememberLocale(pathname: string): void {
  const locale = localeOf(pathname);
  if (
    locale === "en" &&
    (!isTranslated(pathname, lastLocale()) || PASSING.includes(pathname))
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
export const returnPath = (href: string): string =>
  localePath(href, lastLocale());
