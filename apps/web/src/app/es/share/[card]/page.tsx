import type { Metadata } from "next";
import { shareMetadata, ShareView } from "@/views/ShareView";

interface ShareProps {
  params: Promise<{ card: string }>;
}

export async function generateMetadata({
  params,
}: ShareProps): Promise<Metadata> {
  return shareMetadata((await params).card, "es");
}

export default async function SpanishSharePage({ params }: ShareProps) {
  return ShareView({ code: (await params).card, locale: "es" });
}
