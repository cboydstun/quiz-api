import { ImageResponse } from "next/og";
import { CARD_SIZE, CardFrame } from "@/components/og/CardFrame";
import { BRAND_COLORS } from "@/lib/brand";
import { SITE_NAME } from "@/lib/site";

/** The picture for a shared link to a Spanish page. */
export const size = CARD_SIZE;
export const contentType = "image/png";
export const alt = `${SITE_NAME} — práctica de la Parte 107 en español`;

export default function SpanishOpengraphImage() {
  return new ImageResponse(
    <CardFrame
      kicker="Piloto remoto Parte 107"
      footer={["12 temas", "Con reloj", "Respuestas explicadas"]}
    >
      <div
        style={{
          color: BRAND_COLORS["bone-100"],
          fontSize: 76,
          lineHeight: 1.1,
          maxWidth: 900,
        }}
      >
        Práctica Parte 107, gratis y en español
      </div>
      <div
        style={{ color: BRAND_COLORS["mute-400"], fontSize: 30, maxWidth: 880 }}
      >
        Las doce áreas de conocimiento. Cada respuesta explicada. Sin crear una
        cuenta.
      </div>
    </CardFrame>,
    size,
  );
}
