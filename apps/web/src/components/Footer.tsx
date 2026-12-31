"use client";

import { Footer as DsFooter } from "@/components/ds";
import type { Message } from "@/lib/i18n/translate";
import { useLocale } from "@/lib/i18n/use-locale";
import { hasLiveOffers } from "@/lib/offers";

interface PageLink {
  href: string;
  label: Message;
}

interface Column {
  title: Message;
  links: PageLink[];
}

// Every link here resolves. The two legal pages used to 404 — they had been
// linked from the footer since before the redesign with nothing behind them,
// which is also a problem for the Google Analytics terms.
const COLUMNS: Column[] = [
  {
    title: "Program",
    links: [
      { href: "/", label: "Overview" },
      { href: "/quiz", label: "Evaluation" },
      { href: "/exam", label: "Practice Exam" },
      { href: "/trail", label: "Trail" },
      { href: "/flash-cards", label: "Flash Cards" },
      { href: "/study-materials", label: "Study Materials" },
    ],
  },
  {
    title: "Reference",
    links: [
      { href: "/practice-test", label: "Practice Test" },
      { href: "/practice", label: "Practice Questions" },
      { href: "/study-materials", label: "FAA Part 107" },
      { href: "/blog", label: "Blog" },
      { href: "/leaderboard", label: "Standings" },
      ...(hasLiveOffers()
        ? [{ href: "/gear", label: "Gear" } satisfies PageLink]
        : []),
    ],
  },
  {
    title: "Legal",
    links: [
      { href: "/privacy-policy", label: "Privacy Policy" },
      { href: "/terms-of-service", label: "Terms of Service" },
    ],
  },
];

export default function Footer() {
  const { t, path } = useLocale();
  return (
    <DsFooter
      note={t(
        "Independent study tool. Not affiliated with the Federal Aviation Administration.",
      )}
      columns={COLUMNS.map(({ title, links }) => ({
        title: t(title),
        links: links.map(({ href, label }) => ({
          href: path(href),
          label: t(label),
        })),
      }))}
    />
  );
}
