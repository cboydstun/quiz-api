"use client";

import { useEffect } from "react";
import { useLocale } from "@/lib/i18n/use-locale";

/**
 * Keeps <html lang> right as the visitor moves between languages. A browser
 * set to English would otherwise translate the Spanish pages straight back.
 */
export function DocumentLanguage() {
  const { locale } = useLocale();
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.translate = locale === "en";
  }, [locale]);
  return null;
}
