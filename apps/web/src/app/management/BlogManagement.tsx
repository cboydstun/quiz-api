"use client";

import { useEffect, useState, type FormEvent } from "react";
import dynamic from "next/dynamic";
import { gql, type TypedDocumentNode } from "@apollo/client";
import { useMutation, useQuery } from "@apollo/client/react";
import {
  Alert,
  Button,
  buttonClass,
  Modal,
  Panel,
  Spinner,
  Status,
  TextField,
} from "@/components/ds";
import { messageFrom } from "@/lib/errors";

// Only for the preview, so nobody else in Control downloads a Markdown parser.
const Markdown = dynamic(() => import("@/components/Markdown"));

interface BlogPost {
  id: string;
  slug: string;
  title: string;
  description: string;
  body: string;
  publishAt: string | null;
}

const POST_FIELDS = gql`
  fragment PostFields on BlogPost {
    id
    slug
    title
    description
    body
    publishAt
  }
`;

const BLOG_POSTS: TypedDocumentNode<{ blogPosts: BlogPost[] | null }> = gql`
  query BlogPosts {
    blogPosts {
      ...PostFields
    }
  }
  ${POST_FIELDS}
`;

const SAVE_POST: TypedDocumentNode<
  { saveBlogPost: BlogPost | null },
  {
    input: {
      id?: string;
      slug?: string;
      title: string;
      description: string;
      body: string;
    };
  }
> = gql`
  mutation SaveBlogPost($input: BlogPostInput!) {
    saveBlogPost(input: $input) {
      ...PostFields
    }
  }
  ${POST_FIELDS}
`;

const QUEUE_POST: TypedDocumentNode<
  { queueBlogPost: BlogPost | null },
  { id: string }
> = gql`
  mutation QueueBlogPost($id: ID!) {
    queueBlogPost(id: $id) {
      ...PostFields
    }
  }
  ${POST_FIELDS}
`;

const SCHEDULE_POST: TypedDocumentNode<
  { scheduleBlogPost: BlogPost | null },
  { id: string; publishAt: string | null }
> = gql`
  mutation ScheduleBlogPost($id: ID!, $publishAt: String) {
    scheduleBlogPost(id: $id, publishAt: $publishAt) {
      ...PostFields
    }
  }
  ${POST_FIELDS}
`;

const DELETE_POST: TypedDocumentNode<
  { deleteBlogPost: boolean | null },
  { id: string }
> = gql`
  mutation DeleteBlogPost($id: ID!) {
    deleteBlogPost(id: $id)
  }
`;

type Draft = Omit<BlogPost, "id" | "publishAt"> & {
  id?: string;
  live: boolean;
  /** Something was typed that is not saved. */
  changed?: boolean;
};
const EMPTY: Draft = {
  slug: "",
  title: "",
  description: "",
  body: "",
  live: false,
};

/**
 * What is being written, kept for this tab. Saving with a dead session sends the
 * browser to /login, and the text would go with the page.
 */
const DRAFT_KEY = "blog-draft";
function storedDraft(): Draft | null {
  try {
    return JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? "null") as Draft;
  } catch {
    return null;
  }
}

type State = "draft" | "queued" | "live";
function stateOf(post: BlogPost): State {
  if (!post.publishAt) return "draft";
  return Date.parse(post.publishAt) > Date.now() ? "queued" : "live";
}
const TONES = { draft: "neutral", queued: "caution", live: "go" } as const;

/** In the operator's own time zone, unlike the public pages. */
const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });

/** For <input type="datetime-local">, which has no time zone of its own. */
function localInput(iso: string): string {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
}

export default function BlogManagement() {
  const { data, loading, error, refetch } = useQuery(BLOG_POSTS, {
    fetchPolicy: "network-only",
  });
  const [savePost] = useMutation(SAVE_POST);
  const [queuePost] = useMutation(QUEUE_POST);
  const [schedulePost] = useMutation(SCHEDULE_POST);
  const [deletePost] = useMutation(DELETE_POST);

  const [draft, setDraft] = useState<Draft | null>(storedDraft);
  useEffect(() => {
    try {
      if (draft?.changed)
        sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
      else sessionStorage.removeItem(DRAFT_KEY);
    } catch {
      // Storage is full or blocked: the text is still on screen.
    }
  }, [draft]);
  const [preview, setPreview] = useState(false);
  const [dating, setDating] = useState<{ post: BlogPost; at: string } | null>(
    null,
  );
  const [confirming, setConfirming] = useState<{
    title: string;
    text: string;
    action: string;
    run: () => Promise<unknown>;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{
    tone: "go" | "abort";
    text: string;
  } | null>(null);

  /** Runs one change and reports it. True when it went through. */
  const act = async (
    work: () => Promise<{ data?: object | null; error?: unknown }>,
    done: string,
  ): Promise<boolean> => {
    setBusy(true);
    setNotice(null);
    try {
      const result = await work();
      const value = result.data && Object.values(result.data)[0];
      if (!value) throw result.error;
      setNotice({ tone: "go", text: done });
      await refetch();
      return true;
    } catch (err) {
      setNotice({
        tone: "abort",
        text: messageFrom(err, "The change was not saved. Try again."),
      });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft) return;
    const { id, slug, title, description, body } = draft;
    const saved = await act(
      () =>
        savePost({
          variables: {
            input: { id, slug, title, description, body },
          },
        }),
      "Post saved.",
    );
    if (saved) setDraft(null);
  };

  const setTime = (post: BlogPost, publishAt: string | null, done: string) =>
    act(() => schedulePost({ variables: { id: post.id, publishAt } }), done);

  const edit = (post: BlogPost) => {
    setPreview(false);
    setDraft({ ...post, live: stateOf(post) === "live" });
  };

  if (loading && !data) return <Spinner label="Loading posts" />;
  if (error && !data?.blogPosts)
    return (
      <Alert tone="abort">
        {messageFrom(error, "Posts could not be loaded. Try again shortly.")}
      </Alert>
    );
  const posts = data?.blogPosts ?? [];

  const message = notice && (
    <div className="mb-4">
      <Alert tone={notice.tone} onDismiss={() => setNotice(null)}>
        {notice.text}
      </Alert>
    </div>
  );

  const confirmDialog = (
    <Modal
      open={confirming !== null}
      label="Confirm"
      title={confirming?.title ?? ""}
      onDismiss={() => setConfirming(null)}
      actions={
        <>
          <Button variant="ghost" size="sm" onClick={() => setConfirming(null)}>
            Cancel
          </Button>
          <Button
            variant="signal"
            size="sm"
            onClick={() => {
              const run = confirming?.run;
              setConfirming(null);
              void run?.();
            }}
          >
            {confirming?.action}
          </Button>
        </>
      }
    >
      {confirming?.text}
    </Modal>
  );

  if (draft) {
    const set =
      (field: "title" | "slug" | "description" | "body") =>
      (e: { target: { value: string } }) =>
        setDraft({ ...draft, [field]: e.target.value, changed: true });
    return (
      <div>
        <Panel label={draft.id ? "Edit Post" : "New Post"} padding="lg">
          <form onSubmit={save}>
            <TextField
              id="post-title"
              label="Title"
              required
              maxLength={120}
              value={draft.title}
              onChange={set("title")}
            />
            <TextField
              id="post-slug"
              label="Address"
              disabled={draft.live}
              hint={
                draft.live
                  ? "Live: links to it would break"
                  : "After /blog/. Left empty, it is made from the title"
              }
              value={draft.slug}
              onChange={set("slug")}
            />
            <TextField
              id="post-description"
              label="Description"
              required
              maxLength={300}
              hint={`For search results. ${draft.description.length} characters, best under 160`}
              value={draft.description}
              onChange={set("description")}
            />
            <div className="mb-2 flex items-center justify-between gap-4">
              <label htmlFor="post-body" className="label-mono text-mute-500">
                Text, in Markdown
              </label>
              <Button
                size="sm"
                variant="ghost"
                aria-pressed={preview}
                onClick={() => setPreview((v) => !v)}
              >
                Preview
              </Button>
            </div>
            {preview ? (
              // Its links would leave the page, and the text with it.
              <div
                className="mb-5 border border-line-hairline px-5"
                onClickCapture={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
              >
                <Markdown>{draft.body}</Markdown>
              </div>
            ) : (
              <textarea
                id="post-body"
                required
                rows={22}
                value={draft.body}
                onChange={set("body")}
                className="mb-5 block w-full border border-line-hairline bg-ink-950 px-3.5 py-3 font-mono text-sm leading-normal text-bone-100 outline-hidden transition-fast focus:border-signal focus:shadow-glow-focus"
              />
            )}
            {message}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="signal" disabled={busy}>
                {busy ? "Saving" : "Save"}
              </Button>
              <Button
                variant="ghost"
                onClick={() =>
                  draft.changed
                    ? setConfirming({
                        title: "Discard what you wrote?",
                        text: "The changes since the last save are lost.",
                        action: "Discard",
                        run: async () => setDraft(null),
                      })
                    : setDraft(null)
                }
              >
                Cancel
              </Button>
            </div>
          </form>
        </Panel>
        {confirmDialog}
      </div>
    );
  }

  return (
    <div>
      {message}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <p className="m-0 max-w-[60ch] text-sm leading-normal text-mute-400">
          Queued posts come out one a week, on Tuesdays at 14:00 UTC.
        </p>
        <Button
          variant="signal"
          size="sm"
          onClick={() => {
            setPreview(false);
            setDraft(EMPTY);
          }}
        >
          New Post
        </Button>
      </div>

      <Panel label="Posts" meta={`${posts.length} posts`} padding="none">
        {posts.length === 0 && (
          <p className="m-0 p-5 text-sm text-mute-500">No posts yet.</p>
        )}
        <ul className="m-0 flex list-none flex-col p-0">
          {posts.map((post) => {
            const state = stateOf(post);
            return (
              <li
                key={post.id}
                className="border-b border-line-hairline p-5 last:border-b-0"
              >
                <div className="mb-2 flex flex-wrap items-center gap-3">
                  <Status tone={TONES[state]}>{state}</Status>
                  {post.publishAt && (
                    <span className="font-mono text-2xs tracking-mono text-mute-500">
                      {when(post.publishAt)}
                    </span>
                  )}
                </div>
                <h3 className="m-0 mb-1 text-md font-medium text-bone-100">
                  {post.title}
                </h3>
                <p className="m-0 mb-4 text-sm leading-normal text-mute-400">
                  {post.description}
                </p>
                <div
                  role="group"
                  aria-label={post.title}
                  className="flex flex-wrap gap-2"
                >
                  <Button size="sm" onClick={() => edit(post)}>
                    Edit
                  </Button>
                  {state === "draft" && (
                    <Button
                      size="sm"
                      variant="go"
                      disabled={busy}
                      onClick={() =>
                        void act(
                          () => queuePost({ variables: { id: post.id } }),
                          "Post queued.",
                        )
                      }
                    >
                      Add to Queue
                    </Button>
                  )}
                  {state !== "live" && (
                    <>
                      <Button
                        size="sm"
                        disabled={busy}
                        onClick={() =>
                          setDating({
                            post,
                            at: localInput(
                              post.publishAt ?? new Date().toISOString(),
                            ),
                          })
                        }
                      >
                        Set Date
                      </Button>
                      <Button
                        size="sm"
                        disabled={busy}
                        onClick={() =>
                          setConfirming({
                            title: "Publish this post now?",
                            text: `"${post.title}" becomes public straight away.`,
                            action: "Publish",
                            run: () => setTime(post, "now", "Post published."),
                          })
                        }
                      >
                        Publish Now
                      </Button>
                    </>
                  )}
                  {state === "live" && (
                    <a
                      href={`/blog/${post.slug}`}
                      className={buttonClass({ size: "sm" })}
                    >
                      View
                    </a>
                  )}
                  {state !== "draft" && (
                    <Button
                      size="sm"
                      variant="caution"
                      disabled={busy}
                      onClick={() =>
                        setConfirming({
                          title: "Take this post back to a draft?",
                          text:
                            state === "live"
                              ? "Its page disappears, and links to it stop working."
                              : "It leaves the queue. The others keep their dates.",
                          action: "Unpublish",
                          run: () =>
                            setTime(post, null, "Post is a draft again."),
                        })
                      }
                    >
                      Back to Draft
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="abort"
                    disabled={busy}
                    onClick={() =>
                      setConfirming({
                        title: "Delete this post?",
                        text: `"${post.title}" is deleted for good.`,
                        action: "Delete Post",
                        run: () =>
                          act(
                            () => deletePost({ variables: { id: post.id } }),
                            "Post deleted.",
                          ),
                      })
                    }
                  >
                    Delete
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      </Panel>

      {confirmDialog}

      <Modal
        open={dating !== null}
        label="Schedule"
        title="When should it come out?"
        onDismiss={() => setDating(null)}
        actions={
          <>
            <Button variant="ghost" size="sm" onClick={() => setDating(null)}>
              Cancel
            </Button>
            <Button type="submit" form="post-date" variant="signal" size="sm">
              Set Date
            </Button>
          </>
        }
      >
        <form
          id="post-date"
          onSubmit={(event) => {
            event.preventDefault();
            if (!dating) return;
            const { post, at } = dating;
            setDating(null);
            void setTime(post, new Date(at).toISOString(), "Date set.");
          }}
        >
          <TextField
            id="post-publish-at"
            label="Date and time"
            type="datetime-local"
            required
            hint="Your time zone. A time in the past publishes it now"
            value={dating?.at ?? ""}
            onChange={(e) =>
              dating && setDating({ ...dating, at: e.target.value })
            }
          />
        </form>
      </Modal>
    </div>
  );
}
