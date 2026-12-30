"use client";

import { useEffect } from "react";
import { useLocale } from "@/lib/i18n/use-locale";

/** Keeps <html lang> right as the visitor moves between languages. */
export function DocumentLanguage() {
  const { locale } = useLocale();
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  return null;
}
