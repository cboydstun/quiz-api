import type { Metadata } from "next";
import { linkPreview } from "@/lib/i18n/metadata";
import { notFound } from "next/navigation";
import { Label } from "@/components/ds";
import { Offers } from "@/components/Offers";
import { hasLiveOffers } from "@/lib/offers";

const description =
  "Courses, books and equipment for the Part 107 test and the flying after it. Contains affiliate links.";

export const metadata: Metadata = {
  title: "Part 107 Courses and Gear",
  description,
  alternates: { canonical: "/gear" },
  ...linkPreview({
    title: "Part 107 Courses and Gear",
    description,
    url: "/gear",
  }),
};

/** Every live offer. Without one there is no page, and nothing links to it. */
export default function GearPage() {
  if (!hasLiveOffers()) notFound();

  return (
    <div className="mx-auto max-w-mid px-4 py-16 sm:px-8">
      <Label tag="///" className="mb-6">
        Gear
      </Label>
      <h1 className="m-0 mb-4 text-2xl font-medium tracking-tight text-bone-100">
        Part 107 courses and gear
      </h1>
      <p className="m-0 mb-8 max-w-[64ch] text-sm leading-normal text-mute-400">
        None of this is needed to use the quiz, which is free, or to pass the
        test: the FAA publishes its study guide at no charge. We have not tested
        these products.
      </p>
      <Offers
        placement="gear"
        hiddenNote="Product links are not shown on visits from Google Classroom."
      />
    </div>
  );
}
