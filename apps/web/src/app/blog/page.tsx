import type { Metadata } from "next";
import Link from "next/link";
import { Label } from "@/components/ds";
import { formatPostDate } from "@/lib/blog";
import { listPosts } from "@/lib/server/blog";

/** Per request, for the reason `/practice` gives: a build may have no database. */
export const dynamic = "force-dynamic";

const title = "Part 107 Blog: Drone Rules and Test Prep";
const description =
  "Plain explanations of the FAA's Part 107 drone rules, and how to study for the remote pilot knowledge test.";

export async function generateMetadata(): Promise<Metadata> {
  const posts = await listPosts();
  return {
    title,
    description,
    alternates: { canonical: "/blog" },
    openGraph: { title, description, url: "/blog" },
    // An empty page is not worth a place in an index.
    ...(posts.length === 0 && { robots: { index: false, follow: true } }),
  };
}

export default async function BlogPage() {
  const posts = await listPosts();
  return (
    <div className="mx-auto max-w-mid px-4 py-16 sm:px-8">
      <Label tag="///" className="mb-6">
        Blog
      </Label>
      <h1 className="m-0 mb-4 text-2xl font-medium tracking-tight text-bone-100">
        Part 107 rules and test prep
      </h1>
      <p className="m-0 mb-10 max-w-[62ch] text-sm leading-normal text-mute-400">
        The drone rules in plain words, and how to study for the test.
      </p>

      {posts.length === 0 ? (
        <p className="m-0 text-sm text-mute-500">No posts yet.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-px border border-line-hairline bg-line-hairline p-0">
          {posts.map((post) => (
            <li key={post.slug} className="bg-ink-800 p-6">
              <time
                dateTime={post.publishAt.toISOString()}
                className="label-mono text-mute-500"
              >
                {formatPostDate(post.publishAt)}
              </time>
              <h2 className="mt-3 mb-2 text-lg font-medium tracking-tight">
                <Link
                  href={`/blog/${post.slug}`}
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
