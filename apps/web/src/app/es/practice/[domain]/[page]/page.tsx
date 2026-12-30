import type { Metadata } from "next";
import {
  pageNumber,
  practiceDomainMetadata,
  PracticeDomainView,
} from "@/views/PracticeDomainView";

/** A topic's further pages, cached as its first one is. */
export const revalidate = 600;

export function generateStaticParams(): { domain: string; page: string }[] {
  return [];
}

type Props = { params: Promise<{ domain: string; page: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { domain, page } = await params;
  return practiceDomainMetadata(domain, "es", pageNumber(page));
}

export default async function PracticeDomainNextPage({ params }: Props) {
  const { domain, page } = await params;
  return (
    <PracticeDomainView slug={domain} locale="es" page={pageNumber(page)} />
  );
}
