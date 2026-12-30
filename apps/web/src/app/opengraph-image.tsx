import { ImageResponse } from "next/og";
import { CARD_SIZE, CardFrame } from "@/components/og/CardFrame";
import { BRAND_COLORS } from "@/lib/brand";
import { SITE_NAME } from "@/lib/site";

/**
 * The card a shared link unfurls into. There was none, so every post of this
 * site — including the Reddit thread the traffic comes from — rendered as a
 * bare domain and a title.
 */
export const size = CARD_SIZE;
export const contentType = "image/png";
export const alt = `${SITE_NAME} — Part 107 practice tests`;

export default function OpengraphImage() {
  return new ImageResponse(
    <CardFrame
      kicker="Part 107 Remote Pilot"
      footer={["12 Domains", "Timed Runs", "Answers Explained"]}
    >
      <div
        style={{
          color: BRAND_COLORS["bone-100"],
          fontSize: 76,
          lineHeight: 1.1,
          maxWidth: 900,
        }}
      >
        Free Part 107 practice tests
      </div>
      <div
        style={{ color: BRAND_COLORS["mute-400"], fontSize: 30, maxWidth: 880 }}
      >
        Timed runs across all 12 knowledge areas. Every answer explained. No
        account needed to start.
      </div>
    </CardFrame>,
    size,
  );
}
