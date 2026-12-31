import type { Metadata } from "next";
import { translatedMetadata } from "@/lib/i18n/metadata";

export const metadata: Metadata = translatedMetadata(
  "zh",
  "/leaderboard",
  "排行榜",
  "Part 107 答题得分排行榜：总榜、本月、本周和今天。",
);

export default function ChineseLeaderboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
