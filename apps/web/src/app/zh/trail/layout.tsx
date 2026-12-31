import type { Metadata } from "next";
import { translatedMetadata } from "@/lib/i18n/metadata";

export const metadata: Metadata = translatedMetadata(
  "zh",
  "/trail",
  "每日航线：Part 107 每日挑战",
  "每天一条航线，所有人飞同样的八个航段。答对 Part 107 题目才能前进：每次答错都消耗电量，在危险航段还会损伤机体。",
);

export default function ChineseTrailLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
