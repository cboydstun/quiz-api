import type { ReactNode } from "react";
import { BRAND_COLORS, MARK_PATH, MARK_VIEWBOX } from "@/lib/brand";
import { SITE_NAME } from "@/lib/site";

export const CARD_SIZE = { width: 1200, height: 630 };

/**
 * The housing every preview card shares: near-black, hairline rules, no
 * radius, one orange accent. Plain system type rather than Archivo, because
 * loading a font file costs a fetch on every card render for a difference
 * nobody sees at 1200×630.
 *
 * Inline styles, not Tailwind: this is drawn by next/og, which reads no
 * stylesheet and needs `display: flex` on anything with several children.
 */
export function CardFrame({
  kicker,
  footer,
  children,
}: {
  kicker: string;
  footer: string[];
  children: ReactNode;
}) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: BRAND_COLORS["ink-900"],
        padding: 72,
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <svg width={32} height={32} viewBox={MARK_VIEWBOX}>
          <path d={MARK_PATH} fill={BRAND_COLORS.signal} />
        </svg>
        <div
          style={{
            color: BRAND_COLORS["bone-100"],
            fontSize: 26,
            letterSpacing: 6,
            textTransform: "uppercase",
          }}
        >
          {SITE_NAME}
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        <div
          style={{
            color: BRAND_COLORS.signal,
            fontSize: 22,
            letterSpacing: 4,
            textTransform: "uppercase",
          }}
        >
          {`/// ${kicker}`}
        </div>
        {children}
      </div>

      <div
        style={{
          display: "flex",
          gap: 48,
          borderTop: `1px solid ${BRAND_COLORS["ink-600"]}`,
          paddingTop: 28,
          color: BRAND_COLORS["mute-400"],
          fontSize: 24,
          letterSpacing: 3,
          textTransform: "uppercase",
        }}
      >
        {footer.map((item) => (
          <div key={item}>{item}</div>
        ))}
      </div>
    </div>
  );
}
