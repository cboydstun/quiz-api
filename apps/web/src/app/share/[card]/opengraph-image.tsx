import { ImageResponse } from "next/og";
import { notFound } from "next/navigation";
import { CARD_SIZE, CardFrame } from "@/components/og/CardFrame";
import { BRAND_COLORS } from "@/lib/brand";
import { resolveShare } from "@/lib/server/share";
import { shareStats } from "@/lib/share";
import { SITE_NAME } from "@/lib/site";

export const size = CARD_SIZE;
export const contentType = "image/png";
export const alt = `A Part 107 practice result on ${SITE_NAME}`;

const KICKER = {
  quiz: "Run Complete",
  exam: "Practice Exam",
  trail: "The Trail",
  record: "Operator Record",
} as const;

export default async function ShareImage({
  params,
}: {
  params: Promise<{ card: string }>;
}) {
  const share = await resolveShare((await params).card);
  if (!share) notFound();

  const { card, domain } = share;
  const detail = card.kind === "trail" ? card.date : domain;

  return new ImageResponse(
    <CardFrame
      kicker={detail ? `${KICKER[card.kind]} · ${detail}` : KICKER[card.kind]}
      footer={["Free Part 107 Practice", "No Account Needed"]}
    >
      <div style={{ display: "flex", alignItems: "flex-end", gap: 56 }}>
        {shareStats(card).map((stat, i) => {
          const figure = `${stat.value}${stat.unit === "%" ? "%" : ""}`;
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
                {stat.unit === "pts" ? `${stat.label} pts` : stat.label}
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
    size,
  );
}
