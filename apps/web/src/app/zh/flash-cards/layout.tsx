import type { Metadata } from "next";
import { Suspense } from "react";
import { PageIntro } from "@/components/PageIntro";
import { FLASH_CARDS_INTRO } from "@/lib/quiz-intro";
import { translatedMetadata } from "@/lib/i18n/metadata";

export const metadata: Metadata = translatedMetadata(
  "zh",
  "/flash-cards",
  "Part 107 中文记忆卡",
  "用中文记忆卡按主题复习 Part 107 题目，每张都有答案解析。免费，无需账户。",
);

export default function ChineseFlashCardsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={<PageIntro {...FLASH_CARDS_INTRO} loading="Loading deck" />}
    >
      {children}
    </Suspense>
  );
}
