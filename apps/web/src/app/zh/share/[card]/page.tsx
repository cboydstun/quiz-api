import type { Metadata } from "next";
import { shareMetadata, ShareView } from "@/views/ShareView";

interface ShareProps {
  params: Promise<{ card: string }>;
}

export async function generateMetadata({
  params,
}: ShareProps): Promise<Metadata> {
  return shareMetadata((await params).card, "zh");
}

export default async function ChineseSharePage({ params }: ShareProps) {
  return ShareView({ code: (await params).card, locale: "zh" });
}
