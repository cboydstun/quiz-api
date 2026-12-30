import "server-only";
import bank from "@/content/bank.es.json";
import type { Locale } from "@/lib/i18n/locale";

/** The server's `useBankText`: translates by the English wording. */
export function bankTranslator(locale: Locale): (text: string) => string {
  if (locale === "en") return (text) => text;
  const es: Record<string, string> = bank;
  return (text) => (Object.hasOwn(es, text) ? es[text]! : text);
}
