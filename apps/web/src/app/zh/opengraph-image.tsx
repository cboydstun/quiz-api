import { ImageResponse } from "next/og";
import { CARD_SIZE, CardFrame } from "@/components/og/CardFrame";
import { BRAND_COLORS } from "@/lib/brand";
import { SITE_NAME } from "@/lib/site";

/** The picture for a shared link to a Chinese page. */
export const size = CARD_SIZE;
export const contentType = "image/png";
export const alt = `${SITE_NAME} — Part 107 中文练习`;

export default function ChineseOpengraphImage() {
  return new ImageResponse(
    <CardFrame
      kicker="Part 107 遥控飞行员"
      footer={["12 个主题", "计时练习", "答案解析"]}
    >
      <div
        style={{
          color: BRAND_COLORS["bone-100"],
          fontSize: 76,
          lineHeight: 1.1,
          maxWidth: 900,
        }}
      >
        免费的 Part 107 中文练习
      </div>
      <div
        style={{ color: BRAND_COLORS["mute-400"], fontSize: 30, maxWidth: 880 }}
      >
        涵盖全部十二个知识领域，每道题都有解析，无需账户。
      </div>
    </CardFrame>,
    size,
  );
}
