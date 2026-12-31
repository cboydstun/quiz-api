import type { Metadata } from "next";
import { Suspense } from "react";
import { PageIntro } from "@/components/PageIntro";
import { QUIZ_INTRO } from "@/lib/quiz-intro";
import { translatedMetadata } from "@/lib/i18n/metadata";

const title = "Part 107 中文练习：计时答题";
const description =
  "用中文准备 FAA Part 107 考试：随机抽题，可计时或不计时，即时评分并附解析。无需账户。";

export const metadata: Metadata = translatedMetadata(
  "zh",
  "/quiz",
  title,
  description,
);

/** The boundary is required, as in `/quiz`: the page reads the address. */
export default function ChineseQuizLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<PageIntro {...QUIZ_INTRO} loading="Loading bank" />}>
      {children}
    </Suspense>
  );
}
