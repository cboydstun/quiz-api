import type { Metadata } from "next";
import { translatedMetadata } from "@/lib/i18n/metadata";
import { PracticeIndexView } from "@/views/PracticeIndexView";

export const dynamic = "force-dynamic";

const title = "Part 107 分主题中文练习题";
const description =
  "Part 107 中文练习题，按主题分类：法规、空域、气象等。每题都有正确答案和解析。";

export const metadata: Metadata = translatedMetadata(
  "zh",
  "/practice",
  title,
  description,
);

export default function ChinesePracticeIndexPage() {
  return <PracticeIndexView locale="zh" />;
}
