import type { Metadata } from "next";

/** Stops Chrome translating the page back to English before scripts run. */
export const metadata: Metadata = { other: { google: "notranslate" } };

/**
 * The Spanish pages. `lang` is here as well as on <html>, which
 * `DocumentLanguage` sets only once scripts run.
 */
export default function SpanishLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div lang="es" translate="no">
      <p className="m-0 border-b border-line-hairline bg-ink-800 px-4 py-2.5 text-center text-xs leading-normal text-mute-400 sm:px-8 print:hidden">
        El examen real de la FAA es en inglés. En la práctica y en el examen
        puede ver cada pregunta también en inglés.
      </p>
      {children}
    </div>
  );
}
