import { ImageResponse } from "next/og";
import { notFound } from "next/navigation";
import { CARD_SIZE, CardFrame } from "@/components/og/CardFrame";
import { BRAND_COLORS } from "@/lib/brand";
import type { Locale } from "@/lib/i18n/locale";
import { translateName, translator } from "@/lib/i18n/translate";
import { resolveShare } from "@/lib/server/share";
import { shareStats } from "@/lib/share";
import { SHARE_LABEL } from "@/views/ShareView";

export async function shareImage(code: string, locale: Locale) {
  const t = translator(locale);
  const share = await resolveShare(code);
  if (!share) notFound();

  const { card, domain } = share;
  const detail =
    card.kind === "trail" ? card.date : domain && translateName(domain, locale);

  const kicker = t(SHARE_LABEL[card.kind]);

  return new ImageResponse(
    <CardFrame
      kicker={detail ? `${kicker} · ${detail}` : kicker}
      footer={[t("Free Part 107 Practice"), t("No Account Needed")]}
    >
      <div style={{ display: "flex", alignItems: "flex-end", gap: 56 }}>
        {shareStats(card, locale).map((stat, i) => {
          const figure = `${stat.value}${stat.unit === "%" ? (locale === "es" ? " %" : "%") : ""}`;
          // "200 / 200" at full size pushes the other figures off the card.
          const leadSize = figure.length > 6 ? 112 : 160;
          return (
            <div
              key={stat.label}
              style={{ display: "flex", flexDirection: "column", gap: 12 }}
            >
              <div
                style={{
                  display: "flex",
                  color: BRAND_COLORS["mute-400"],
                  fontSize: 22,
                  letterSpacing: 3,
                  textTransform: "uppercase",
                }}
              >
                {stat.unit === "pts" ? `${stat.label} ${t("pts")}` : stat.label}
              </div>
              <div
                style={{
                  display: "flex",
                  color:
                    i > 0 && stat.tone
                      ? BRAND_COLORS[stat.tone]
                      : BRAND_COLORS["bone-100"],
                  fontSize: i === 0 ? leadSize : 52,
                  lineHeight: 1,
                }}
              >
                {figure}
              </div>
            </div>
          );
        })}
      </div>
    </CardFrame>,
    CARD_SIZE,
  );
}
