import type { Metadata } from "next";
import { alternatesFor } from "@/lib/i18n/locale";

const title = "Part 107 Practice Exam";
const description =
  "A free, full-length Part 107 practice exam: 60 questions in 120 minutes, in the FAA's published mix, scored by topic with every miss explained. No account required.";

export const metadata: Metadata = {
  title,
  description,
  alternates: alternatesFor("/exam", "en"),
  openGraph: { title, description, url: "/exam" },
};

export default function ExamLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
