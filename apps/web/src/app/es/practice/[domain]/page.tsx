import type { Metadata } from "next";
import {
  practiceDomainMetadata,
  PracticeDomainView,
} from "@/views/PracticeDomainView";

/** Cached as `/practice/[domain]` is, for the reasons given there. */
export const revalidate = 600;

export function generateStaticParams(): { domain: string }[] {
  return [];
}

type Props = { params: Promise<{ domain: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return practiceDomainMetadata((await params).domain, "es");
}

export default async function PracticeDomainPage({ params }: Props) {
  return <PracticeDomainView slug={(await params).domain} locale="es" />;
}
