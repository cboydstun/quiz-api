import type { Metadata } from "next";
import { translatedMetadata } from "@/lib/i18n/metadata";
import { StudyMaterialsView } from "@/views/StudyMaterialsView";

export const metadata: Metadata = translatedMetadata(
  "zh",
  "/study-materials",
  "Part 107 学习资料",
  "FAA 遥控飞行员学习指南、补充它的现行文件，以及 Part 107 考试的现行形式，用中文说明。",
);

export default function ChineseStudyMaterialsPage() {
  return <StudyMaterialsView locale="zh" />;
}
