import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { buttonClass, Label } from "@/components/ds";
import Markdown from "@/components/Markdown";
import { Offers } from "@/components/Offers";
import { blogMetadata, formatPostDate, inLocale } from "@/lib/blog";
import { LOCALES, localePath, type Locale } from "@/lib/i18n/locale";
import { translator } from "@/lib/i18n/translate";
import { publisher, serializeJsonLd } from "@/lib/json-ld";
import { findPost } from "@/lib/server/blog";
import { siteOrigin } from "@/lib/site";

export async function blogPostMetadata(
  slug: string,
  locale: Locale,
): Promise<Metadata> {
  const post = await findPost(slug);
  const text = post && inLocale(post, locale);
  if (!text) return {};
  const base = blogMetadata({
    path: `/blog/${post.slug}`,
    title: text.title,
    description: text.description,
    locale,
    bilingual: inLocale(post, "es") !== null,
  });
  return {
    ...base,
    openGraph: {
      ...base.openGraph,
      type: "article",
      publishedTime: post.publishAt.toISOString(),
      modifiedTime: post.updatedAt.toISOString(),
    },
  };
}

export async function BlogPostView({
  slug,
  locale,
}: {
  slug: string;
  locale: Locale;
}) {
  const t = translator(locale);
  const post = await findPost(slug);
  if (!post) notFound();
  const text = inLocale(post, locale);
  // Not translated: the English is better than nothing. Temporary, as it may be.
  if (!text) redirect(`/blog/${post.slug}`);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: text.title,
    description: text.description,
    inLanguage: LOCALES[locale].lang,
    datePublished: post.publishAt.toISOString(),
    // Written ahead of time, so the last edit is usually before it came out.
    dateModified: new Date(
      Math.max(post.publishAt.getTime(), post.updatedAt.getTime()),
    ).toISOString(),
    author: publisher(),
    publisher: publisher(),
    mainEntityOfPage: `${siteOrigin()}${localePath(`/blog/${post.slug}`, locale)}`,
  };

  return (
    <article className="mx-auto max-w-mid px-4 py-16 sm:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <Label tag="///" className="mb-6">
        <Link
          href={localePath("/blog", locale)}
          className="transition-fast hover:text-signal"
        >
          {t("Blog")}
        </Link>
      </Label>
      <h1 className="m-0 mb-4 max-w-[28ch] text-2xl font-medium tracking-tight text-bone-100">
        {text.title}
      </h1>
      <time
        dateTime={post.publishAt.toISOString()}
        className="label-mono text-mute-500"
      >
        {formatPostDate(post.publishAt, locale)}
      </time>
      <div className="mt-10">
        <Markdown locale={locale}>{text.body}</Markdown>
      </div>

      <div className="mt-16 border border-line-hairline bg-ink-800 p-6 sm:p-8">
        <h2 className="m-0 mb-3 text-xl font-medium tracking-tight text-bone-100">
          {t("Test yourself on it")}
        </h2>
        <p className="m-0 mb-5 max-w-[56ch] text-sm leading-normal text-mute-400">
          {t("Free Part 107 practice, no account needed.")}
        </p>
        <div className="flex flex-wrap gap-2">
          <Link
            href={localePath("/exam", locale)}
            className={buttonClass({ variant: "signal" })}
          >
            {t("Full Practice Exam")}
          </Link>
          <Link
            href={localePath("/practice", locale)}
            className={buttonClass()}
          >
            {t("Questions by Topic")}
          </Link>
        </div>
      </div>

      <Offers placement="blog" className="mt-8" />
    </article>
  );
}
