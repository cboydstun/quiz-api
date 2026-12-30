import type { ReactNode } from "react";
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
        background: "#0a0a0b",
        padding: 72,
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <div style={{ width: 16, height: 16, background: "#ff5c1a" }} />
        <div
          style={{
            color: "#e8e6e3",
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
            color: "#ff5c1a",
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
          borderTop: "1px solid #26262a",
          paddingTop: 28,
          color: "#8a8a8f",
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
