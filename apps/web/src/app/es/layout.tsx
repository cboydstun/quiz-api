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
    <div lang="es">
      <p className="m-0 border-b border-line-hairline bg-ink-800 px-4 py-2.5 text-center text-xs leading-normal text-mute-400 sm:px-8">
        El examen real de la FAA es en inglés. Cada pregunta se puede ver
        también en inglés.
      </p>
      {children}
    </div>
  );
}
