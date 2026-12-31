"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { localeOf, localePath, type Locale } from "./locale";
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
       * another language a reason with no translation gives way to the fallback.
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

/** Each its own download, and only in its own language. */
const BANK_FILES: Record<Exclude<Locale, "en">, () => Promise<Bank>> = {
  es: () => import("@/content/bank.es.json").then((file) => file.default),
  zh: () => import("@/content/bank.zh.json").then((file) => file.default),
};
const banks: Partial<Record<Locale, Bank>> = {};

/**
 * Translates text from the question bank, by its English wording. A question
 * edited since it was translated therefore shows in English, not wrongly
 * translated. Only what is displayed changes: answers are chosen, graded and
 * saved in English.
 *
 * `ready` is false while the file loads, which never happens on English pages.
 * If it cannot be loaded the questions stay in English.
 */
export function useBankText() {
  const { locale } = useLocale();
  const [loaded, setLoaded] = useState(banks);
  const [original, setOriginal] = useState(false);

  useEffect(() => {
    if (locale === "en" || loaded[locale]) return;
    let current = true;
    BANK_FILES[locale]()
      .catch((err: unknown) => {
        console.error("Error loading the translated bank:", err);
        return {} as Bank;
      })
      .then((next) => {
        if (Object.keys(next).length > 0) banks[locale] = next;
        if (current) setLoaded((held) => ({ ...held, [locale]: next }));
      });
    return () => {
      current = false;
    };
  }, [locale, loaded]);

  return useMemo(() => {
    const translated = locale !== "en";
    const bank = loaded[locale];
    return {
      ready: !translated || bank !== undefined,
      bankText: (text: string) =>
        !original && bank && Object.hasOwn(bank, text) ? bank[text]! : text,
      /** Null on English pages: there is nothing to switch. */
      original: translated ? original : null,
      toggleOriginal: () => setOriginal((value) => !value),
    };
  }, [loaded, locale, original]);
}
