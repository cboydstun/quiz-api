import type { Metadata } from "next";
import { translatedMetadata } from "@/lib/i18n/metadata";
import { HomeView } from "@/views/HomeView";

export const dynamic = "force-dynamic";

const title = "FAA Part 107 中文模拟考试与练习题，免费";
const description =
  "免费的 FAA 遥控飞行员（Part 107）中文备考练习：完整模拟考试、分主题练习题和答案解析。无需账户。";

export const metadata: Metadata = {
  ...translatedMetadata("zh", "/", title, description),
  title: { absolute: title },
};

export default function ChineseHome() {
  return <HomeView locale="zh" />;
}
