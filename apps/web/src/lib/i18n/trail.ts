import story from "@/content/trail.es.json";
import type { Locale } from "./locale";

const ES: Record<string, string> = story;

/**
 * The trail's story and terrain names, which the server writes in English.
 * Only for the screen: the terrain is also a key the drawing looks up.
 */
export function trailText(text: string, locale: Locale): string {
  return locale === "es" && Object.hasOwn(ES, text) ? ES[text]! : text;
}
