import type { Metadata } from "next";
import {
  practiceTestMetadata,
  PracticeTestView,
} from "@/views/PracticeTestView";

/**
 * Per request, as `/practice` is: a build may have no database. The questions
 * behind it are kept for a minute.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = practiceTestMetadata("zh");

export default function ChinesePracticeTestPage() {
  return <PracticeTestView locale="zh" />;
}
