import type { Metadata } from "next";
import { translatedMetadata } from "@/lib/i18n/metadata";

export const metadata: Metadata = translatedMetadata(
  "zh",
  "/register",
  "注册",
  "免费注册账户，保存您的 Part 107 练习、查看各主题正确率并进入排行榜。",
);

export default function ChineseRegisterLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
