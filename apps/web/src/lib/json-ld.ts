import { SITE_NAME, siteOrigin } from "./site";

/**
 * Serialises structured data for a <script> element. JSON.stringify leaves "<"
 * alone, so a question containing "</script>" would close the element early;
 * the escape is still valid JSON and parses back to the same string.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/** Who publishes the site, for the `publisher` of any structured data. */
export function publisher() {
  return {
    "@type": "Organization",
    name: SITE_NAME,
    url: siteOrigin(),
    // Search engines ignore a relative logo URL.
    logo: `${siteOrigin()}/logo-512.png`,
  };
}
