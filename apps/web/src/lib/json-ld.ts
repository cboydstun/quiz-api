/**
 * Serialises structured data for a <script> element. JSON.stringify leaves "<"
 * alone, so a question containing "</script>" would close the element early;
 * the escape is still valid JSON and parses back to the same string.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
