import type { Locale } from "@/lib/i18n/locale";
import { translator } from "@/lib/i18n/translate";

/**
 * The API sends ISO strings. A missing value is common (an account that never
 * signed in), and one that cannot be read says nothing a reader can use, so both
 * print as "N/A".
 */
export const formatDate = (
  timestamp: string | null | undefined,
  locale: Locale = "en",
): string => {
  if (!timestamp) return translator(locale)("N/A");
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return translator(locale)("N/A");

  return date.toLocaleString(locale === "es" ? "es-US" : "en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
};
