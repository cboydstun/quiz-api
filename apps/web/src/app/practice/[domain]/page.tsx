import type { Metadata } from "next";
import {
  practiceDomainMetadata,
  PracticeDomainView,
} from "@/views/PracticeDomainView";

/**
 * One page per FAA knowledge area, server-rendered with the questions, their
 * answers and their explanations in the HTML.
 *
 * This is the piece of the site that can actually rank. Everything else is a
 * client component behind Apollo, so a crawler sees an empty shell; the bank
 * was the most valuable long-tail content in the product and none of it was
 * readable without an account.
 *
 * Rendered on first request, then cached for ten minutes at a time. The
 * build prerenders none of them, because a build has no guaranteed connection
 * to the database. A failed read throws rather than rendering: on a refresh
 * Next keeps serving the last good page, and with no page yet the visitor gets
 * a 500 a crawler will retry, not a 404 it will act on. The cost is that an
 * edit made in /management shows here only after the ten minutes are up and
 * one more visitor has been served the old page, which triggers the refresh.
 */
export const revalidate = 600;

export function generateStaticParams(): { domain: string }[] {
  return [];
}

type Props = { params: Promise<{ domain: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return practiceDomainMetadata((await params).domain, "en");
}

export default async function PracticeDomainPage({ params }: Props) {
  return <PracticeDomainView slug={(await params).domain} locale="en" />;
}
