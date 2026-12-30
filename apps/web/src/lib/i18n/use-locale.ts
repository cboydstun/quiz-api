"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { localeOf, localePath } from "./locale";
import { ES } from "./es";
import { messageFrom } from "@/lib/errors";
import { translateName, translator, type Message } from "./translate";

/** The page's language, and everything that depends on it. */
export function useLocale() {
  const locale = localeOf(usePathname() ?? "/");
  return useMemo(
    () => ({
      locale,
      t: translator(locale),
      name: (text: string) => translateName(text, locale),
      path: (href: string) => localePath(href, locale),
      /**
       * Why something failed. The server explains itself in English, so in
       * Spanish a reason with no translation gives way to the fallback.
       */
      errorText: (err: unknown, fallback: Message) => {
        const reason = messageFrom(err, fallback);
        if (locale === "en") return reason;
        return translator(locale)(
          Object.hasOwn(ES, reason) ? (reason as Message) : fallback,
        );
      },
    }),
    [locale],
  );
}

type Bank = Record<string, string>;
let bank: Bank | null = null;

/**
 * Translates text from the question bank, by its English wording. A question
 * edited since it was translated therefore shows in English, not wrongly in
 * Spanish. Only what is displayed changes: answers are chosen, graded and
 * saved in English.
 *
 * `ready` is false while the file loads, which only happens on Spanish pages.
 * If it cannot be loaded the questions stay in English.
 */
export function useBankText() {
  const { locale } = useLocale();
  const [loaded, setLoaded] = useState<Bank | null>(bank);
  const [original, setOriginal] = useState(false);

  useEffect(() => {
    if (locale !== "es" || loaded) return;
    let current = true;
    import("@/content/bank.es.json")
      .then((file) => file.default as Bank)
      .catch((err: unknown) => {
        console.error("Error loading the translated bank:", err);
        return {} as Bank;
      })
      .then((next) => {
        if (Object.keys(next).length > 0) bank = next;
        if (current) setLoaded(next);
      });
    return () => {
      current = false;
    };
  }, [locale, loaded]);

  return useMemo(() => {
    const translated = locale === "es";
    return {
      ready: !translated || loaded !== null,
      bankText: (text: string) =>
        translated && !original && loaded && Object.hasOwn(loaded, text)
          ? loaded[text]!
          : text,
      /** Null on English pages: there is nothing to switch. */
      original: translated ? original : null,
      toggleOriginal: () => setOriginal((value) => !value),
    };
  }, [loaded, locale, original]);
}
