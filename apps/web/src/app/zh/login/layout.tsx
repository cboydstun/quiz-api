import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "登录",
  description: "登录您的 Drone Pilot Quiz 账户。",
  robots: { index: false, follow: false },
};

export default function ChineseLoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
