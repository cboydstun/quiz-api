import "server-only";
import { cache } from "react";
import { and, desc, eq, like, lte } from "drizzle-orm";
import { blogPosts, getDb } from "@quiz/db";
import { cached, withTimeout } from "./cache";

/**
 * Reads for the public blog. A post is live once its time has come, so both
 * compare against the clock: a draft or a queued post does not exist here.
 */
export interface PostSummary {
  slug: string;
  title: string;
  description: string;
  /** Null, with the rest of the Spanish, on a post that has none. */
  titleEs: string | null;
  descriptionEs: string | null;
  publishAt: Date;
  updatedAt: Date;
}
export type Post = PostSummary & { body: string; bodyEs: string | null };

const SUMMARY = {
  slug: blogPosts.slug,
  title: blogPosts.title,
  description: blogPosts.description,
  titleEs: blogPosts.titleEs,
  descriptionEs: blogPosts.descriptionEs,
  publishAt: blogPosts.publishAt,
  updatedAt: blogPosts.updatedAt,
};

export function listPosts(): Promise<PostSummary[]> {
  return cached("posts", 60_000, () =>
    withTimeout(async () => {
      const rows = await getDb()
        .select(SUMMARY)
        .from(blogPosts)
        .where(lte(blogPosts.publishAt, new Date()))
        .orderBy(desc(blogPosts.publishAt));
      return rows as PostSummary[];
    }, "listPosts"),
  );
}

/** Live posts that send their reader to this topic's questions, newest first. */
export function listPostsAbout(topicSlug: string): Promise<PostSummary[]> {
  return cached(`posts:${topicSlug}`, 60_000, () =>
    withTimeout(async () => {
      const rows = await getDb()
        .select(SUMMARY)
        .from(blogPosts)
        .where(
          and(
            lte(blogPosts.publishAt, new Date()),
            like(blogPosts.body, `%](/practice/${topicSlug})%`),
          ),
        )
        .orderBy(desc(blogPosts.publishAt))
        .limit(5);
      return rows as PostSummary[];
    }, "listPostsAbout"),
  );
}

/**
 * Once per request and no longer, so that a post taken down is gone. Anyone can
 * ask for any address, so one that could not be a post's is not looked up.
 */
export const findPost = cache(async (slug: string): Promise<Post | null> => {
  if (!/^[a-z0-9-]{1,100}$/.test(slug)) return null;
  return withTimeout(async () => {
    const [row] = await getDb()
      .select({ ...SUMMARY, body: blogPosts.body, bodyEs: blogPosts.bodyEs })
      .from(blogPosts)
      .where(
        and(eq(blogPosts.slug, slug), lte(blogPosts.publishAt, new Date())),
      )
      .limit(1);
    return (row as Post | undefined) ?? null;
  }, "findPost");
});
