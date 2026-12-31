import Link from "next/link";
import { TRAIL_LEGS } from "@quiz/graphql";
import { buttonClass, Label, Readout, Rule } from "@/components/ds";
import { localePath, type Locale } from "@/lib/i18n/locale";
import { translateName, translator } from "@/lib/i18n/translate";
import { publisher, serializeJsonLd } from "@/lib/json-ld";
import { countQuestions, listDomains } from "@/lib/server/bank";
import { orNull } from "@/lib/server/cache";
import { countUsers } from "@/lib/server/users";
import { domainSlug, SITE_NAME, siteOrigin } from "@/lib/site";

/** Shown for a figure that could not be read. "0 items" would be a claim. */
const UNKNOWN = "—";

/** Below this, the operator count argues against signing up rather than for it. */
const MIN_OPERATORS_TO_SHOW = 250;

const CAPABILITIES = [
  {
    code: "01",
    title: "Every Part 107 topic",
    body: "The bank is sorted into twelve knowledge areas, and the practice exam draws from it in the FAA's own published mix.",
  },
  {
    code: "02",
    title: "Timed evaluation runs",
    body: "Medium and hard runs hold you to a per-question clock, so the pace you train at is the pace you sit at.",
  },
  {
    code: "03",
    title: "Answers explained",
    body: "Every run ends with what the right answer was and why, and offers to re-run just the ones you missed.",
  },
] as const;

export async function HomeView({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const path = (href: string) => localePath(href, locale);
  const [domains, bankSize, operators] = await Promise.all([
    orNull(listDomains()),
    orNull(countQuestions()),
    orNull(countUsers()),
  ]);

  /**
   * Structured data for the site itself. The search box action is what
   * produces a sitelinks search box, and the Organization block is what lets
   * a search engine attribute the practice pages to something.
   */
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: siteOrigin(),
    description:
      "Free Part 107 practice tests for the FAA remote pilot certificate.",
    publisher: publisher(),
  };

  return (
    <div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />

      <section className="grid-overlay relative border-b border-line-hairline bg-ink-900">
        <div className="mx-auto max-w-shell px-4 pt-24 pb-20 sm:px-8 sm:pt-32 sm:pb-24">
          <Label tag="///" className="mb-8">
            {t("Part 107 Remote Pilot · Evaluation System")}
          </Label>
          {/*
            The headline carries the words somebody actually searches for.
            "Ace the test before becoming an ace pilot" contained none of
            "Part 107", "FAA", "practice test" or "drone".
          */}
          <h1 className="m-0 max-w-[20ch] text-4xl leading-tight font-semibold tracking-tight text-bone-100 md:text-5xl">
            {t("Free Part 107 practice tests for the FAA drone license.")}
          </h1>
          <p className="mt-8 max-w-[58ch] text-md leading-normal text-mute-400">
            {t(
              "A disciplined training environment for the FAA remote pilot certificate. Timed runs, a full-length practice exam, every answer explained, and per-domain accuracy you can act on.",
            )}
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <Link
              href={path("/quiz")}
              className={buttonClass({ variant: "signal", size: "lg" })}
            >
              {t("Begin Evaluation")}
            </Link>
            <Link
              href={path("/exam")}
              className={buttonClass({ variant: "outline", size: "lg" })}
            >
              {t("Full Practice Exam")}
            </Link>
            <Link
              href={path("/practice")}
              className={buttonClass({ variant: "outline", size: "lg" })}
            >
              {t("Browse Questions")}
            </Link>
            <Link
              href={path("/practice-test")}
              className={buttonClass({ variant: "outline", size: "lg" })}
            >
              {t("Full test with answers")}
            </Link>
          </div>
        </div>
        {/* The seam is the gutter: panels butt together on a 1px hairline. */}
        <div className="grid grid-cols-2 gap-px border-t border-line-hairline bg-line-hairline lg:grid-cols-4">
          <div className="bg-ink-900">
            <Readout
              label={t("Bank Size")}
              value={bankSize ?? UNKNOWN}
              unit={bankSize === null ? undefined : t("items")}
            />
          </div>
          <div className="bg-ink-900">
            <Readout label={t("Domains")} value={domains?.length ?? UNKNOWN} />
          </div>
          {/*
            The operator count is shown only once it is evidence of anything.
            "10,000+" was invented and had to go; rendering the true figure of
            2 is worse than saying nothing, because it is the one number on the
            page arguing against signing up. Below the threshold the slot shows
            what the run costs instead, which is the more persuasive fact.
          */}
          <div className="bg-ink-900">
            {operators !== null && operators >= MIN_OPERATORS_TO_SHOW ? (
              <Readout label={t("Operators")} value={operators} />
            ) : (
              <Readout label={t("Price")} value={t("Free")} tone="go" />
            )}
          </div>
          <div className="bg-ink-900">
            <Readout label={t("Account Needed")} value={t("No")} tone="go" />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-shell px-4 py-20 sm:px-8 sm:py-24">
        <Rule label={t("Capability")} className="mb-10" />
        <div className="grid gap-px border border-line-hairline bg-line-hairline md:grid-cols-3">
          {CAPABILITIES.map((c) => (
            <div key={c.code} className="bg-ink-800 p-6 sm:p-8">
              <Label className="mb-6">{c.code}</Label>
              <h2 className="m-0 mb-4 text-xl font-medium tracking-tight text-bone-100">
                {t(c.title)}
              </h2>
              <p className="m-0 text-sm leading-normal text-mute-500">
                {t(c.body)}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/*
        The trail is a different proposition from an evaluation run and is sold
        as one: same bank, one attempt, and it can be lost. It sits above the
        domain list because it is the only thing on the page that expires.
      */}
      <section className="mx-auto max-w-shell px-4 pb-20 sm:px-8 sm:pb-24">
        <Rule label={t("Daily")} className="mb-8" />
        <div className="grid gap-px border border-line-hairline bg-line-hairline md:grid-cols-[2fr_1fr]">
          <div className="bg-ink-800 p-6 sm:p-8">
            <Label tag="///" className="mb-6">
              {t("The Trail")}
            </Label>
            <h2 className="m-0 mb-4 max-w-[24ch] text-xl font-medium tracking-tight text-bone-100">
              {t("One route a day. Eight legs. No second attempt.")}
            </h2>
            <p className="m-0 max-w-[60ch] text-sm leading-normal text-mute-500">
              {t(
                "Every operator flies the same route today. Each leg is a knowledge area dressed as terrain, and the questions are what get you across it. Miss too many and you go down where you went down.",
              )}
            </p>
          </div>
          <div className="flex flex-col justify-between gap-6 bg-ink-800 p-6 sm:p-8">
            {/* A thin bank flies a shorter trail; the number must not lie. */}
            <Readout
              label={t("Legs")}
              value={Math.min(TRAIL_LEGS, domains?.length ?? TRAIL_LEGS)}
              tone="signal"
            />
            <Link
              href={path("/trail")}
              className={buttonClass({ variant: "signal", size: "md" })}
            >
              {t("Fly Today's Trail")}
            </Link>
          </div>
        </div>
      </section>

      {domains && (
        <section className="mx-auto max-w-shell px-4 pb-20 sm:px-8 sm:pb-24">
          <Rule label={t("Domains Covered")} className="mb-8" />
          {/*
          Each domain links to its own study page. These were flat text, which
          meant the twelve subject names most likely to match a search were on
          the site but led nowhere.
        */}
          <div className="grid grid-cols-1 gap-px border border-line-hairline bg-line-hairline sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {domains.map((domain, i) => (
              <Link
                key={domain}
                href={path(`/practice/${domainSlug(domain)}`)}
                className="flex items-baseline gap-4 bg-ink-800 p-5 transition-fast hover:bg-ink-700 focus-signal"
              >
                <span className="font-mono text-3xs tracking-mono text-signal">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="text-sm text-mute-400">
                  {translateName(domain, locale)}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="border-t border-line-hairline bg-ink-800">
        <div className="mx-auto flex max-w-shell flex-wrap items-end justify-between gap-10 px-4 py-16 sm:px-8 sm:py-20">
          <div>
            <h2 className="m-0 max-w-[24ch] text-2xl font-medium tracking-tight text-bone-100">
              {t("Start with a ten-item run. No account required.")}
            </h2>
            <p className="mt-4 text-sm text-mute-500">
              {t("Scores are recorded once you sign in.")}
            </p>
          </div>
          <Link
            href={path("/quiz")}
            className={buttonClass({ variant: "signal", size: "lg" })}
          >
            {t("Begin Evaluation")}
          </Link>
        </div>
      </section>
    </div>
  );
}
