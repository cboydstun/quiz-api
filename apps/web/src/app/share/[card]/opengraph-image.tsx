import { ImageResponse } from "next/og";
import { notFound } from "next/navigation";
import { CARD_SIZE, CardFrame } from "@/components/og/CardFrame";
import { resolveShare } from "@/lib/server/share";
import { shareStats } from "@/lib/share";

export const size = CARD_SIZE;
export const contentType = "image/png";
export const alt = "A Part 107 practice result on Drone Pilot Quiz";

const KICKER = {
  quiz: "Run Complete",
  trail: "The Trail",
  record: "Operator Record",
} as const;

// --color-go and --color-abort: next/og cannot read the stylesheet.
const TONE = { go: "#2fd37a", abort: "#ff3b30" } as const;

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
                  color: "#8a8a8f",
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
                  color: i > 0 && stat.tone ? TONE[stat.tone] : "#e8e6e3",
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
