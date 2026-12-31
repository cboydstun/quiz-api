import es from "@/content/trail.es.json";
import zh from "@/content/trail.zh.json";
import type { Locale } from "./locale";

const STORY: Record<Exclude<Locale, "en">, Record<string, string>> = { es, zh };

/**
 * The trail's story and terrain names, which the server writes in English.
 * Only for the screen: the terrain is also a key the drawing looks up.
 */
export function trailText(text: string, locale: Locale): string {
  return locale !== "en" && Object.hasOwn(STORY[locale], text)
    ? STORY[locale][text]!
    : text;
}
