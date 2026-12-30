import Link from "next/link";
import {
  EXAM_AREAS,
  EXAM_ITEMS,
  EXAM_MINUTES,
  EXAM_PASS_PERCENT,
} from "@quiz/graphql";
import { buttonClass, Label, Panel, Readout } from "@/components/ds";
import { Offers } from "@/components/Offers";
import { localePath, type Locale } from "@/lib/i18n/locale";
import { translateName, translator, type Message } from "@/lib/i18n/translate";

const PDF_URL =
  "https://www.faa.gov/sites/faa.gov/files/regulations_policies/handbooks_manuals/aviation/remote_pilot_study_guide.pdf";

/**
 * What the 2016 guide is missing. Checked against the FAA's site on
 * December 30, 2026; the testing advisory is reissued every month or two, so
 * the link goes to the page that lists the latest.
 */
const CURRENT_DOCUMENTS: { title: Message; href: string; detail: Message }[] = [
  {
    title: "14 CFR part 107",
    href: "https://www.ecfr.gov/current/title-14/chapter-I/subchapter-F/part-107",
    detail:
      "The rules themselves: operating limits, waivers and airspace authorization. When anything else disagrees with it, this is right.",
  },
  {
    title: "AC 107-2A, Small Unmanned Aircraft System",
    href: "https://www.faa.gov/documentLibrary/media/Advisory_Circular/AC_107-2A.pdf",
    detail:
      "The FAA's own explanation of part 107, from February 2021. Covers operations over people, night operations and Remote ID.",
  },
  {
    title: "FAA-S-ACS-10B, Remote Pilot Airman Certification Standards",
    href: "https://www.faa.gov/training_testing/testing/acs/uas_acs.pdf",
    detail:
      "Every knowledge area the test can ask about, each with its code. The codes on your test report point back to it. Its percentage table is older than the topic mix above.",
  },
  {
    title: "Airman Testing Community Advisories",
    href: "https://www.faa.gov/training_testing/testing",
    detail: "Where the FAA announces changes to the test.",
  },
];

// The twelve airman-certification topics, grouped the way the study guide
// itself is organised. These are reference copy, not data — the question
// bank's own domains come from the `domain` column.
const SECTIONS: { code: string; title: Message; items: Message[] }[] = [
  {
    code: "01",
    title: "Applicable regulations",
    items: [
      "Operating rules · 14 CFR 107",
      "Certification and waivers",
      "Remote pilot responsibilities",
    ],
  },
  {
    code: "02",
    title: "Airspace and requirements",
    items: [
      "Airspace classification and operating requirements",
      "Special use airspace",
      "Authorization via LAANC",
      "Airport operations",
    ],
  },
  {
    code: "03",
    title: "Weather and performance",
    items: [
      "Aviation weather sources",
      "Effects of weather on small unmanned aircraft performance",
      "Loading and center of gravity",
      "Determining aircraft performance",
    ],
  },
  {
    code: "04",
    title: "Operations",
    items: [
      "Emergency procedures",
      "Crew resource management",
      "Radio communication procedures",
      "Physiological effects of drugs and alcohol",
      "Aeronautical decision-making and judgment",
      "Maintenance and preflight inspection procedures",
    ],
  },
];

export function StudyMaterialsView({ locale }: { locale: Locale }) {
  const t = translator(locale);
  return (
    <div className="mx-auto max-w-mid px-4 sm:px-8 py-16">
      <Label tag="///" className="mb-6">
        {t("Reference")}
      </Label>
      <h1 className="m-0 mb-4 text-2xl font-medium tracking-tight text-bone-100">
        {t("FAA remote pilot study guide")}
      </h1>
      <p className="m-0 mb-8 max-w-[64ch] text-sm leading-normal text-mute-500">
        {t(
          "Published by the Federal Aviation Administration in 2016. It is still the place to start, but it predates the current rules on night flight, flying over people and Remote ID. The documents below cover those.",
        )}
      </p>

      <div className="mb-10 flex flex-wrap gap-2">
        <a
          href={PDF_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClass({ variant: "signal", size: "md" })}
        >
          {t("Download PDF")}
        </a>
        <a
          href={PDF_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClass({ variant: "ghost", size: "md" })}
        >
          {t("Open in Browser")}
        </a>
      </div>

      <section aria-labelledby="test-format" className="mb-10">
        <h2
          id="test-format"
          className="m-0 mb-4 text-lg font-medium tracking-tight text-bone-100"
        >
          {t("What the test looks like")}
        </h2>
        <div className="grid grid-cols-1 gap-px border border-line-hairline bg-line-hairline sm:grid-cols-3">
          <div className="bg-ink-800">
            <Readout label={t("Questions")} value={EXAM_ITEMS} />
          </div>
          <div className="bg-ink-800">
            <Readout label={t("Minutes")} value={EXAM_MINUTES} />
          </div>
          <div className="bg-ink-800">
            <Readout label={t("To Pass")} value={EXAM_PASS_PERCENT} unit="%" />
          </div>
        </div>
        <ul className="m-0 list-none border border-t-0 border-line-hairline bg-ink-800 p-4">
          {EXAM_AREAS.map((area) => (
            <li
              key={area.name}
              className="flex justify-between gap-4 py-1.5 text-sm text-mute-400"
            >
              <span>{translateName(area.name, locale)}</span>
              <span className="font-mono text-bone-100">{area.items}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 mb-4 max-w-[64ch] text-sm leading-normal text-mute-500">
          {t(
            "The question counts per topic follow the percentages in the FAA test provider's bulletin of September 29, 2025. The real test also has 5 questions that do not count.",
          )}
        </p>
        <p className="mt-0 mb-4 max-w-[64ch] text-sm leading-normal text-mute-500">
          {t(
            "Since October 26, 2026 it also has questions with a chart image on screen that is not in the printed testing supplement. The images come from current FAA VFR charts, and the FAA does not publish them in advance, so practice reading whole sectional charts rather than the supplement's figures. The practice exam here has no images.",
          )}
        </p>
        <Link
          href={localePath("/exam", locale)}
          className={buttonClass({ variant: "outline", size: "md" })}
        >
          {t("Take a Practice Exam")}
        </Link>
      </section>

      <section aria-labelledby="current-rules" className="mb-10">
        <h2
          id="current-rules"
          className="m-0 mb-4 text-lg font-medium tracking-tight text-bone-100"
        >
          {t("Read these with the guide")}
        </h2>
        <ul className="m-0 grid list-none gap-px border border-line-hairline bg-line-hairline p-0">
          {CURRENT_DOCUMENTS.map((doc) => (
            <li key={doc.href} className="bg-ink-800 p-5">
              <a
                href={doc.href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-medium text-bone-100 underline transition-fast hover:text-signal"
              >
                {t(doc.title)}
              </a>
              <p className="mt-2 mb-0 max-w-[64ch] text-sm leading-normal text-mute-500">
                {t(doc.detail)}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <h2 className="m-0 mb-4 text-lg font-medium tracking-tight text-bone-100">
        {t("What the 2016 guide covers")}
      </h2>
      <div className="mb-8 grid gap-px border border-line-hairline bg-line-hairline md:grid-cols-2">
        {SECTIONS.map((section) => (
          <div key={section.code} className="bg-ink-800 p-5">
            <Label className="mb-4">
              {section.code} &middot; {t(section.title)}
            </Label>
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {section.items.map((item) => (
                <li
                  key={item}
                  className="border-l border-line-hairline pl-4 text-sm text-mute-400"
                >
                  {t(item)}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      {/* 6.7 MB, so only once somebody scrolls to it. Not on a phone, where most
          browsers cannot show a PDF inside a page. */}
      <Panel
        label={t("Study Guide Preview")}
        meta="PDF"
        padding="none"
        className="max-sm:hidden"
      >
        <div className="aspect-video">
          <iframe
            loading="lazy"
            src={PDF_URL}
            className="h-full w-full"
            title={t("FAA Remote Pilot Study Guide PDF")}
          />
        </div>
      </Panel>

      <Offers placement="study_materials" className="mt-8" />
    </div>
  );
}
