import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { blogPosts, type UserRow } from "@quiz/db";
import { nextSlot, slugify } from "../resolvers/blog";
import { createHarness, type TestHarness } from "./harness";

const FIELDS =
  "id slug title description body titleEs descriptionEs bodyEs publishAt";
interface Post {
  id: string;
  slug: string;
  title: string;
  publishAt: string | null;
}

describe("the weekly slot", () => {
  it.each([
    ["2026-12-30T17:00:00Z", "2027-01-05T14:00:00.000Z"], // a Wednesday
    ["2027-01-05T13:59:59Z", "2027-01-05T14:00:00.000Z"], // just before
    ["2027-01-05T14:00:00Z", "2027-01-12T14:00:00.000Z"], // on it
    ["2027-01-05T18:00:00Z", "2027-01-12T14:00:00.000Z"], // later that day
    ["2027-02-28T00:00:00Z", "2027-03-02T14:00:00.000Z"], // over a month end
  ])("after %s is %s", (after, slot) => {
    expect(nextSlot(new Date(after)).toISOString()).toBe(slot);
  });
});

it.each([
  ["What's New in Part 107?", "whats-new-in-part-107"],
  ["  Évaluation — 10 tips  ", "evaluation-10-tips"],
])("makes an address from %j", (title, slug) => {
  expect(slugify(title)).toBe(slug);
});

describe("blog posts", () => {
  let h: TestHarness;
  let owner: UserRow;
  beforeAll(async () => {
    h = await createHarness();
    owner = await h.createUser({ role: "SUPER_ADMIN" });
  });
  afterAll(() => h.close());
  beforeEach(async () => {
    await h.db.delete(blogPosts);
  });

  const as = <T>(user: UserRow, query: string, variables = {}) =>
    h.execute<T>(query, { token: h.tokenFor(user), variables });
  const save = (input: object, user = owner) =>
    as<{ saveBlogPost: Post }>(
      user,
      `mutation ($input: BlogPostInput!) { saveBlogPost(input: $input) { ${FIELDS} } }`,
      { input: { title: "A post", description: "d", body: "b", ...input } },
    );
  const draft = async (input: object = {}) =>
    (await save(input)).data!.saveBlogPost;
  const queue = (id: string) =>
    as<{ queueBlogPost: Post }>(
      owner,
      `mutation ($id: ID!) { queueBlogPost(id: $id) { ${FIELDS} } }`,
      { id },
    );
  const schedule = (id: string, publishAt: string | null) =>
    as<{ scheduleBlogPost: Post }>(
      owner,
      `mutation ($id: ID!, $at: String) { scheduleBlogPost(id: $id, publishAt: $at) { ${FIELDS} } }`,
      { id, at: publishAt },
    );

  it("starts as a draft with an address made from the title", async () => {
    expect(await draft({ title: "Night flying rules" })).toMatchObject({
      slug: "night-flying-rules",
      publishAt: null,
    });
  });

  it("queues one a week, each after the last", async () => {
    const posts = [
      await draft({ title: "One" }),
      await draft({ title: "Two" }),
      await draft({ title: "Three" }),
    ];
    const times: number[] = [];
    for (const { id } of posts)
      times.push(Date.parse((await queue(id)).data!.queueBlogPost.publishAt!));
    expect(times[0]).toBe(nextSlot(new Date()).getTime());
    const week = 7 * 86_400_000;
    expect([times[1]! - times[0]!, times[2]! - times[1]!]).toEqual([
      week,
      week,
    ]);
    // Queueing twice must not push it back.
    expect((await queue(posts[0]!.id)).errors).toHaveLength(1);
  });

  it("fills the first free week, not the one after the furthest post", async () => {
    const far = await draft({ title: "Far" });
    await schedule(far.id, "2027-12-28T14:00:00Z");
    const [a, b, c] = [
      await draft({ title: "A" }),
      await draft({ title: "B" }),
      await draft({ title: "C" }),
    ];
    const first = (await queue(a.id)).data!.queueBlogPost.publishAt;
    expect(first).toBe(nextSlot(new Date()).toISOString());
    await queue(b.id);
    await schedule(a.id, null);
    expect((await queue(c.id)).data!.queueBlogPost.publishAt).toBe(first);
  });

  it("gives posts queued at the same moment a week each", async () => {
    const drafts = [
      await draft({ title: "A" }),
      await draft({ title: "B" }),
      await draft({ title: "C" }),
    ];
    const queued = await Promise.all(drafts.map(({ id }) => queue(id)));
    expect(
      new Set(queued.map((r) => r.data!.queueBlogPost.publishAt)).size,
    ).toBe(3);
  });

  it("refuses a time another post has, and says so", async () => {
    const [a, b] = [await draft({ title: "A" }), await draft({ title: "B" })];
    await schedule(a.id, "2027-03-01T09:00:00Z");
    expect(
      (await schedule(b.id, "2027-03-01T09:00:00Z")).errors[0]!.message,
    ).toMatch(/at that time/);
  });

  it("publishes by the server's clock", async () => {
    const { id } = await draft();
    const { publishAt } = (await schedule(id, "now")).data!.scheduleBlogPost;
    expect(Date.parse(publishAt!)).toBeLessThanOrEqual(Date.now());
  });

  it("makes the address again when a draft's is emptied", async () => {
    const { id } = await draft({ title: "Old name" });
    expect(
      (await save({ id, title: "New name" })).data!.saveBlogPost.slug,
    ).toBe("old-name");
    expect(
      (await save({ id, title: "New name", slug: "" })).data!.saveBlogPost.slug,
    ).toBe("new-name");
    await schedule(id, "now");
    expect(
      (await save({ id, title: "Newer", slug: "" })).data!.saveBlogPost.slug,
    ).toBe("new-name");
  });

  it("can be dated by hand and taken back", async () => {
    const { id } = await draft();
    const at = "2027-03-01T09:00:00.000Z";
    expect((await schedule(id, at)).data!.scheduleBlogPost.publishAt).toBe(at);
    expect(
      (await schedule(id, null)).data!.scheduleBlogPost.publishAt,
    ).toBeNull();
    expect((await schedule(id, "soon")).errors[0]!.message).toMatch(/date/);
  });

  it("keeps the address of a live post", async () => {
    const post = await draft();
    await schedule(post.id, "2026-01-01T00:00:00Z");
    expect(
      (await save({ id: post.id, slug: "elsewhere" })).errors[0]!.message,
    ).toMatch(/live/);
    const edited = await save({ id: post.id, title: "Retitled" });
    expect(edited.data!.saveBlogPost).toMatchObject({
      slug: post.slug,
      title: "Retitled",
      publishAt: "2026-01-01T00:00:00.000Z",
    });
  });

  it("refuses an address already taken, new or edited", async () => {
    await draft({ title: "Taken" });
    expect((await save({ title: "Taken" })).errors[0]!.message).toMatch(
      /already has that address/,
    );
    const other = await draft({ title: "Other" });
    expect(
      (await save({ id: other.id, slug: "taken" })).errors[0]!.message,
    ).toMatch(/already has that address/);
  });

  it.each([
    [{ title: " " }, /title is empty/],
    [{ title: "x".repeat(121) }, /over 120/],
    [{ slug: "No Spaces" }, /address/],
    [{ title: "???" }, /address/],
    [{ id: "nope" }, /not found/],
  ])("refuses %j", async (input, message) => {
    expect((await save(input)).errors[0]!.message).toMatch(message);
  });

  describe("in Spanish", () => {
    const es = {
      titleEs: "Título",
      descriptionEs: "Descripción",
      bodyEs: "Texto",
    };
    const none = { titleEs: null, descriptionEs: null, bodyEs: null };

    it("is optional", async () => {
      expect(await draft()).toMatchObject(none);
      expect(await draft({ title: "Both", ...es })).toMatchObject(es);
    });

    it("stays when a save leaves it out, and goes when it is emptied", async () => {
      const { id } = await draft(es);
      expect(
        (await save({ id, title: "Edited" })).data!.saveBlogPost,
      ).toMatchObject({ title: "Edited", ...es });
      expect(
        (await save({ id, titleEs: "", descriptionEs: null, bodyEs: " " }))
          .data!.saveBlogPost,
      ).toMatchObject(none);
    });

    it.each([
      [{ ...es, bodyEs: "" }, "The Spanish body is empty"],
      [{ titleEs: "Solo esto" }, "The Spanish description is empty"],
      [
        { ...es, titleEs: "x".repeat(121) },
        "The Spanish title is over 120 characters",
      ],
    ])("refuses %j", async (input, message) => {
      expect((await save(input)).errors[0]!.message).toBe(message);
    });
  });

  it("deletes a post", async () => {
    const { id } = await draft();
    const remove = () =>
      as(owner, `mutation ($id: ID!) { deleteBlogPost(id: $id) }`, { id });
    expect((await remove()).data).toEqual({ deleteBlogPost: true });
    expect((await remove()).errors[0]!.message).toBe("Post not found");
  });

  // Drafts are private, and even an ADMIN does not publish.
  it.each(["USER", "EDITOR", "ADMIN"] as const)(
    "is closed to %s",
    async (role) => {
      const { id } = await draft();
      const user = await h.createUser({ role });
      for (const operation of [
        "{ blogPosts { id } }",
        `mutation { saveBlogPost(input: { title: "t", description: "d", body: "b" }) { id } }`,
        `mutation { queueBlogPost(id: "${id}") { id } }`,
        `mutation { scheduleBlogPost(id: "${id}") { id } }`,
        `mutation { deleteBlogPost(id: "${id}") }`,
      ])
        expect((await as(user, operation)).errors[0]!.message).toMatch(
          /^Forbidden/,
        );
    },
  );

  it("asks a signed-out caller to sign in", async () => {
    expect((await h.execute("{ blogPosts { id } }")).errors[0]!.message).toBe(
      "Authorization header must be provided",
    );
  });
});
