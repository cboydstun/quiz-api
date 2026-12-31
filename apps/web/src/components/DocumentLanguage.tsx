"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { LOCALES, rememberLocale } from "@/lib/i18n/locale";
import { useLocale } from "@/lib/i18n/use-locale";

/**
 * Keeps <html lang> right as the visitor moves between languages. A browser
 * set to English would otherwise translate the other languages straight back.
 */
export function DocumentLanguage() {
  const { locale } = useLocale();
  const pathname = usePathname();
  useEffect(() => rememberLocale(pathname), [pathname]);
  useEffect(() => {
    document.documentElement.lang = LOCALES[locale].lang;
    document.documentElement.translate = locale === "en";
  }, [locale]);
  return null;
}
