import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "个人记录",
  description: "您的 Part 107 练习记录和各主题正确率。",
  robots: { index: false, follow: false },
};

export default function ChineseProfileLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
