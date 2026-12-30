import "server-only";
import { and, desc, eq, lte } from "drizzle-orm";
import { blogPosts, getDb } from "@quiz/db";
import { cached, withTimeout, type ReadOptions } from "./cache";

/**
 * Reads for the public blog. A post is live once its time has come, so both
 * compare against the clock: a draft or a queued post does not exist here.
 */
export interface PostSummary {
  slug: string;
  title: string;
  description: string;
  publishAt: Date;
  updatedAt: Date;
}
export type Post = PostSummary & { body: string };

const SUMMARY = {
  slug: blogPosts.slug,
  title: blogPosts.title,
  description: blogPosts.description,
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

export function findPost(
  slug: string,
  options?: ReadOptions,
): Promise<Post | null> {
  return cached(
    `post:${slug}`,
    60_000,
    () =>
      withTimeout(async () => {
        const [row] = await getDb()
          .select({ ...SUMMARY, body: blogPosts.body })
          .from(blogPosts)
          .where(
            and(eq(blogPosts.slug, slug), lte(blogPosts.publishAt, new Date())),
          )
          .limit(1);
        return (row as Post | undefined) ?? null;
      }, "findPost"),
    options,
  );
}
