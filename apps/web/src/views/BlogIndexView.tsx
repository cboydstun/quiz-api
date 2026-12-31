import type { Metadata } from "next";
import Link from "next/link";
import { Label } from "@/components/ds";
import { blogMetadata, formatPostDate, inLocale } from "@/lib/blog";
import { localePath, type Locale } from "@/lib/i18n/locale";
import { translator } from "@/lib/i18n/translate";
import { listPosts } from "@/lib/server/blog";

/** Live posts in this language, newest first. */
async function postsIn(locale: Locale) {
  return (await listPosts()).flatMap((post) => {
    const text = inLocale(post, locale);
    return text
      ? [{ slug: post.slug, publishAt: post.publishAt, ...text }]
      : [];
  });
}

export async function blogIndexMetadata(locale: Locale): Promise<Metadata> {
  const t = translator(locale);
  const [posts, spanish] = await Promise.all([postsIn(locale), postsIn("es")]);
  return {
    ...blogMetadata({
      path: "/blog",
      title: t("Part 107 Blog: Drone Rules and Test Prep"),
      description: t(
        "Plain explanations of the FAA's Part 107 drone rules, and how to study for the remote pilot knowledge test.",
      ),
      locale,
      bilingual: spanish.length > 0,
    }),
    // An empty page is not worth a place in an index.
    ...(posts.length === 0 && { robots: { index: false, follow: true } }),
  };
}

export async function BlogIndexView({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const posts = await postsIn(locale);
  return (
    <div className="mx-auto max-w-mid px-4 py-16 sm:px-8">
      <Label tag="///" className="mb-6">
        {t("Blog")}
      </Label>
      <h1 className="m-0 mb-4 text-2xl font-medium tracking-tight text-bone-100">
        {t("Part 107 rules and test prep")}
      </h1>
      <p className="m-0 mb-10 max-w-[62ch] text-sm leading-normal text-mute-400">
        {t("The drone rules in plain words, and how to study for the test.")}
      </p>

      {posts.length === 0 ? (
        <p className="m-0 text-sm text-mute-500">{t("No posts yet.")}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-px border border-line-hairline bg-line-hairline p-0">
          {posts.map((post) => (
            <li key={post.slug} className="bg-ink-800 p-6">
              <time
                dateTime={post.publishAt.toISOString()}
                className="label-mono text-mute-500"
              >
                {formatPostDate(post.publishAt, locale)}
              </time>
              <h2 className="mt-3 mb-2 text-lg font-medium tracking-tight">
                <Link
                  href={localePath(`/blog/${post.slug}`, locale)}
                  className="text-bone-100 transition-fast hover:text-signal"
                >
                  {post.title}
                </Link>
              </h2>
              <p className="m-0 max-w-[62ch] text-sm leading-normal text-mute-400">
                {post.description}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
