import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonClass, Label } from "@/components/ds";
import Markdown from "@/components/Markdown";
import { formatPostDate } from "@/lib/blog";
import { publisher, serializeJsonLd } from "@/lib/json-ld";
import { findPost } from "@/lib/server/blog";
import { siteOrigin } from "@/lib/site";

/**
 * Cached for ten minutes at a time, like `/practice/[domain]`. So a queued post
 * whose page was asked for early appears up to ten minutes and one visit late,
 * and an edit takes as long to show.
 */
export const revalidate = 600;

export function generateStaticParams(): { slug: string }[] {
  return [];
}

type Props = { params: Promise<{ slug: string }> };

async function load({ params }: Props) {
  const { slug } = await params;
  // A miss is cached as a 404, so it has to come from the database.
  return (await findPost(slug)) ?? (await findPost(slug, { fresh: true }));
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const post = await load(props);
  if (!post) return {};
  const { title, description, slug } = post;
  return {
    title,
    description,
    alternates: { canonical: `/blog/${slug}` },
    openGraph: {
      title,
      description,
      url: `/blog/${slug}`,
      type: "article",
      publishedTime: post.publishAt.toISOString(),
      modifiedTime: post.updatedAt.toISOString(),
    },
  };
}

export default async function BlogPostPage(props: Props) {
  const post = await load(props);
  if (!post) notFound();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.description,
    datePublished: post.publishAt.toISOString(),
    // Written ahead of time, so the last edit is usually before it came out.
    dateModified: new Date(
      Math.max(post.publishAt.getTime(), post.updatedAt.getTime()),
    ).toISOString(),
    author: publisher(),
    publisher: publisher(),
    mainEntityOfPage: `${siteOrigin()}/blog/${post.slug}`,
  };

  return (
    <article className="mx-auto max-w-mid px-4 py-16 sm:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <Label tag="///" className="mb-6">
        <Link href="/blog" className="transition-fast hover:text-signal">
          Blog
        </Link>
      </Label>
      <h1 className="m-0 mb-4 max-w-[28ch] text-2xl font-medium tracking-tight text-bone-100">
        {post.title}
      </h1>
      <time
        dateTime={post.publishAt.toISOString()}
        className="label-mono text-mute-500"
      >
        {formatPostDate(post.publishAt)}
      </time>
      <div className="mt-10">
        <Markdown>{post.body}</Markdown>
      </div>

      <div className="mt-16 border border-line-hairline bg-ink-800 p-6 sm:p-8">
        <h2 className="m-0 mb-3 text-xl font-medium tracking-tight text-bone-100">
          Test yourself on it
        </h2>
        <p className="m-0 mb-5 max-w-[56ch] text-sm leading-normal text-mute-400">
          Free Part 107 practice, no account needed.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href="/exam" className={buttonClass({ variant: "signal" })}>
            Full Practice Exam
          </Link>
          <Link href="/practice" className={buttonClass()}>
            Questions by Topic
          </Link>
        </div>
      </div>
    </article>
  );
}
