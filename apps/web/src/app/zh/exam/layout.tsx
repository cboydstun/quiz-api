import type { Metadata } from "next";
import { translatedMetadata } from "@/lib/i18n/metadata";

const title = "Part 107 完整模拟考试，计时作答";
const description =
  "免费的 Part 107 中文模拟考试：120 分钟 60 道题，主题比例与 FAA 一致，每道错题都有解析。无需账户。";

export const metadata: Metadata = translatedMetadata(
  "zh",
  "/exam",
  title,
  description,
);

export default function ChineseExamLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
