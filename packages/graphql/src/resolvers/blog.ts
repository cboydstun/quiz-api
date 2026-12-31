import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { blogPosts, type BlogPostRow, type Role } from "@quiz/db";
import type { GraphQLContext } from "../context";
import type { BlogPostInput, Resolvers } from "../generated/types";
import { requireRole } from "../auth/guards";
import { badInput, notFound } from "../errors";
import { isUniqueViolation, toIso } from "../shared";

const BLOG_ROLES: Role[] = ["SUPER_ADMIN"];
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const LIMITS = { title: 120, description: 300, body: 60_000, slug: 100 };

/** The queue comes out on Tuesdays at 14:00 UTC, morning across the US. */
const SLOT = { weekday: 2, hour: 14 };
const DAY_MS = 86_400_000;

/** The first slot after `after`. */
export function nextSlot(after: Date): Date {
  const slot = new Date(
    Date.UTC(
      after.getUTCFullYear(),
      after.getUTCMonth(),
      after.getUTCDate() + ((SLOT.weekday - after.getUTCDay() + 7) % 7),
      SLOT.hour,
    ),
  );
  return slot > after ? slot : new Date(slot.getTime() + 7 * DAY_MS);
}

export function slugify(title: string): string {
  return title
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\u0300-\u036f'’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, LIMITS.slug)
    .replace(/^-+|-+$/g, "");
}

const isLive = (post: BlogPostRow) =>
  post.publishAt !== null && post.publishAt.getTime() <= Date.now();

async function findPost(
  context: GraphQLContext,
  id: string,
): Promise<BlogPostRow> {
  const [post] = UUID.test(id)
    ? await context.db
        .select()
        .from(blogPosts)
        .where(eq(blogPosts.id, id))
        .limit(1)
    : [];
  if (!post) throw notFound("Post not found");
  return post;
}

async function setPublishAt(
  context: GraphQLContext,
  id: string,
  publishAt: Date | null,
): Promise<BlogPostRow> {
  const [post] = await context.db
    .update(blogPosts)
    .set({ publishAt })
    .where(eq(blogPosts.id, id))
    .returning()
    .catch((error: unknown) => {
      if (isUniqueViolation(error)) {
        throw badInput("Another post comes out at that time");
      }
      throw error;
    });
  if (!post) throw notFound("Post not found");
  return post;
}

/**
 * Puts a draft in the first week no post holds. One statement, as neon-http has
 * no transactions; the unique index settles two of them running at once, and the
 * loser looks again. Undefined when the post already has a date.
 */
async function takeNextSlot(
  context: GraphQLContext,
  id: string,
  triesLeft = 3,
): Promise<BlogPostRow | undefined> {
  const first = nextSlot(new Date()).toISOString();
  try {
    const [post] = await context.db
      .update(blogPosts)
      .set({
        // Hours, not days: a day is 23 or 25 of them where the clocks change.
        publishAt: sql`(
          select slot from generate_series(
            ${first}::timestamptz,
            ${first}::timestamptz + interval '87600 hours',
            interval '168 hours'
          ) as slot
          where not exists (
            select 1 from ${blogPosts} other where other.publish_at = slot
          )
          order by slot limit 1
        )`,
      })
      .where(and(eq(blogPosts.id, id), isNull(blogPosts.publishAt)))
      .returning();
    return post;
  } catch (error) {
    if (!isUniqueViolation(error) || triesLeft === 0) throw error;
    return takeNextSlot(context, id, triesLeft - 1);
  }
}

function required(
  value: string,
  field: "title" | "description" | "body",
  name: string = field,
) {
  const text = value.trim();
  if (!text) throw badInput(`The ${name} is empty`);
  if (text.length > LIMITS[field]) {
    throw badInput(`The ${name} is over ${LIMITS[field]} characters`);
  }
  return text;
}

/**
 * The Spanish columns to write. None when the input leaves all three out: a page
 * opened before they existed must not erase them.
 */
function spanish(input: BlogPostInput) {
  const { titleEs, descriptionEs, bodyEs } = input;
  const given = [titleEs, descriptionEs, bodyEs];
  if (given.every((value) => value === undefined)) return {};
  if (given.every((value) => !value?.trim())) {
    return { titleEs: null, descriptionEs: null, bodyEs: null };
  }
  return {
    titleEs: required(titleEs ?? "", "title", "Spanish title"),
    descriptionEs: required(
      descriptionEs ?? "",
      "description",
      "Spanish description",
    ),
    bodyEs: required(bodyEs ?? "", "body", "Spanish body"),
  };
}

export const blogResolvers: Resolvers = {
  BlogPost: {
    publishAt: (post) => toIso(post.publishAt),
    updatedAt: (post) => post.updatedAt.toISOString(),
  },

  Query: {
    blogPosts: async (_parent, _args, context) => {
      await requireRole(context, BLOG_ROLES);
      return context.db
        .select()
        .from(blogPosts)
        .orderBy(
          sql`${blogPosts.publishAt} desc nulls first`,
          desc(blogPosts.createdAt),
        );
    },
  },

  Mutation: {
    saveBlogPost: async (_parent, { input }, context) => {
      await requireRole(context, BLOG_ROLES);
      const existing = input.id ? await findPost(context, input.id) : null;

      const title = required(input.title, "title");
      // Emptied, it is made from the title again; left out, or live, it stays.
      const kept =
        input.slug == null || (existing && isLive(existing))
          ? existing?.slug
          : undefined;
      const slug = input.slug?.trim() || kept || slugify(title);
      if (!SLUG.test(slug) || slug.length > LIMITS.slug) {
        throw badInput(
          "The address may only hold lowercase letters, digits and single hyphens",
        );
      }
      if (existing && isLive(existing) && slug !== existing.slug) {
        throw badInput(
          "This post is live, so its address cannot change: links to it would break",
        );
      }
      const values = {
        slug,
        title,
        description: required(input.description, "description"),
        body: required(input.body, "body"),
        ...spanish(input),
        updatedAt: new Date(),
      };

      // On conflict rather than a check first: neon-http has no transactions.
      const [saved] = existing
        ? await context.db
            .update(blogPosts)
            .set(values)
            .where(
              sql`${blogPosts.id} = ${existing.id} and not exists (
                select 1 from ${blogPosts} other
                where other.slug = ${slug} and other.id <> ${existing.id}
              )`,
            )
            .returning()
        : await context.db
            .insert(blogPosts)
            .values(values)
            .onConflictDoNothing({ target: blogPosts.slug })
            .returning();
      if (!saved) throw badInput("Another post already has that address");
      return saved;
    },

    queueBlogPost: async (_parent, { id }, context) => {
      await requireRole(context, BLOG_ROLES);
      await findPost(context, id);
      const queued = await takeNextSlot(context, id);
      if (!queued) throw badInput("This post already has a date");
      return queued;
    },

    scheduleBlogPost: async (_parent, { id, publishAt }, context) => {
      await requireRole(context, BLOG_ROLES);
      await findPost(context, id);
      if (!publishAt) return setPublishAt(context, id, null);
      // The caller's clock may run fast, and leave the post queued.
      const when = publishAt === "now" ? new Date() : new Date(publishAt);
      if (Number.isNaN(when.getTime())) throw badInput("That is not a date");
      return setPublishAt(context, id, when);
    },

    deleteBlogPost: async (_parent, { id }, context) => {
      await requireRole(context, BLOG_ROLES);
      const post = await findPost(context, id);
      await context.db.delete(blogPosts).where(eq(blogPosts.id, post.id));
      return true;
    },
  },
};
