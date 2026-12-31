import { beforeEach, describe, expect, it } from "vitest";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { GraphQLError } from "graphql";
import { createRecordingClient } from "@/test-utils/apollo";
import BlogManagement from "./BlogManagement";

const post = (title: string, publishAt: string | null) => ({
  __typename: "BlogPost",
  id: title,
  slug: title.toLowerCase(),
  title,
  description: `About ${title}`,
  body: "## Heading\n\nSome **text**.",
  titleEs: title === "Live" ? "En vivo" : null,
  descriptionEs: title === "Live" ? "Sobre esto" : null,
  bodyEs: title === "Live" ? "## Encabezado" : null,
  publishAt,
});
const posts = [
  post("Draft", null),
  post("Queued", "2999-01-01T14:00:00.000Z"),
  post("Live", "2020-01-01T14:00:00.000Z"),
];

function show(fail?: string) {
  const recorder = createRecordingClient(({ operationName }) => {
    if (operationName === "BlogPosts") return { data: { blogPosts: posts } };
    if (fail) return { data: null, errors: [new GraphQLError(fail)] };
    const field = operationName[0]!.toLowerCase() + operationName.slice(1);
    return {
      data: { [field]: field === "deleteBlogPost" ? true : posts[0] },
    };
  });
  render(
    <recorder.Provider>
      <BlogManagement />
    </recorder.Provider>,
  );
  const sent = (name: string) =>
    recorder.operations
      .filter((op) => op.operationName === name)
      .map((op) => op.variables);
  return { ...recorder, sent };
}
const row = async (title: string) =>
  within(await screen.findByRole("group", { name: title }));

beforeEach(() => sessionStorage.clear());

describe("BlogManagement", () => {
  it("offers each post what its state allows", async () => {
    show();
    const names = async (title: string) =>
      (await row(title)).getAllByRole("button").map((b) => b.textContent);
    expect(await names("Draft")).toEqual([
      "Edit",
      "Add to Queue",
      "Set Date",
      "Publish Now",
      "Delete",
    ]);
    expect(await names("Queued")).toEqual([
      "Edit",
      "Set Date",
      "Publish Now",
      "Back to Draft",
      "Delete",
    ]);
    expect(await names("Live")).toEqual(["Edit", "Back to Draft", "Delete"]);
    expect(
      (await row("Live")).getByRole("link", { name: "View" }),
    ).toHaveAttribute("href", "/blog/live");
  });

  it("queues a draft", async () => {
    const { sent } = show();
    await userEvent.click(
      (await row("Draft")).getByRole("button", { name: "Add to Queue" }),
    );
    expect(await screen.findByText("Post queued.")).toBeVisible();
    expect(sent("QueueBlogPost")).toEqual([{ id: "Draft" }]);
  });

  it("asks before publishing or deleting", async () => {
    const { sent } = show();
    await userEvent.click(
      (await row("Draft")).getByRole("button", { name: "Publish Now" }),
    );
    expect(sent("ScheduleBlogPost")).toEqual([]);
    await userEvent.click(screen.getByRole("button", { name: "Publish" }));
    await waitFor(() => expect(sent("ScheduleBlogPost")).toHaveLength(1));
    await userEvent.click(
      (await row("Live")).getByRole("button", { name: "Delete" }),
    );
    expect(sent("DeleteBlogPost")).toEqual([]);
    await userEvent.click(screen.getByRole("button", { name: "Delete Post" }));
    await waitFor(() =>
      expect(sent("DeleteBlogPost")).toEqual([{ id: "Live" }]),
    );
  });

  it("dates a post in the operator's time zone", async () => {
    const { sent } = show();
    await userEvent.click(
      (await row("Draft")).getByRole("button", { name: "Set Date" }),
    );
    const field = screen.getByLabelText("Date and time");
    await userEvent.clear(field);
    await userEvent.type(field, "2027-03-01T09:30");
    await userEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Set Date",
      }),
    );
    await waitFor(() =>
      expect(sent("ScheduleBlogPost")).toEqual([
        {
          id: "Draft",
          publishAt: new Date("2027-03-01T09:30").toISOString(),
        },
      ]),
    );
  });

  it("keeps what was written when saving fails", async () => {
    show("Another post already has that address");
    await userEvent.click(
      await screen.findByRole("button", { name: "New Post" }),
    );
    await userEvent.type(screen.getByLabelText("Title"), "Mine");
    await userEvent.type(screen.getByLabelText("Description"), "d");
    await userEvent.type(screen.getByLabelText("Text, in Markdown"), "words");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/already has that address/)).toBeVisible();
    expect(screen.getByLabelText("Title")).toHaveValue("Mine");
  });

  it("brings the text back after the page is lost, until it is discarded", async () => {
    show();
    await userEvent.click(
      await screen.findByRole("button", { name: "New Post" }),
    );
    await userEvent.type(screen.getByLabelText("Title"), "Mine");
    cleanup();
    show();
    expect(await screen.findByLabelText("Title")).toHaveValue("Mine");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await userEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(await screen.findByText("Live")).toBeVisible();
    cleanup();
    show();
    expect(
      await screen.findByRole("button", { name: "New Post" }),
    ).toBeVisible();
  });

  it("keeps both languages while switching, and saves them together", async () => {
    const { sent } = show();
    await userEvent.click(
      (await row("Draft")).getByRole("button", { name: "Edit" }),
    );
    await userEvent.type(screen.getByLabelText("Title"), "!");
    await userEvent.click(screen.getByRole("button", { name: "Spanish" }));
    expect(screen.getByLabelText("Title")).toHaveValue("");
    await userEvent.type(screen.getByLabelText("Title"), "Borrador");
    await userEvent.type(screen.getByLabelText("Description"), "Uno");
    await userEvent.type(screen.getByLabelText("Text, in Markdown"), "Texto");
    await userEvent.click(screen.getByRole("button", { name: "English" }));
    expect(screen.getByLabelText("Title")).toHaveValue("Draft!");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(sent("SaveBlogPost")).toMatchObject([
        {
          input: {
            title: "Draft!",
            titleEs: "Borrador",
            descriptionEs: "Uno",
            bodyEs: "Texto",
          },
        },
      ]),
    );
    expect(await screen.findByText("Post saved.")).toBeVisible();
  });

  it("asks for a look at the Spanish when only the English changed", async () => {
    show();
    await userEvent.click(
      (await row("Live")).getByRole("button", { name: "Edit" }),
    );
    await userEvent.type(screen.getByLabelText("Title"), "!");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/check that the Spanish/)).toBeVisible();
  });

  it("leaves the Spanish alone when saving text stored before there was any", async () => {
    sessionStorage.setItem(
      "blog-draft",
      JSON.stringify({
        id: "Live",
        slug: "live",
        title: "Live",
        description: "d",
        body: "b",
        live: true,
        changed: true,
      }),
    );
    const { sent } = show();
    await userEvent.click(await screen.findByRole("button", { name: "Save" }));
    await waitFor(() => expect(sent("SaveBlogPost")).toHaveLength(1));
    const { input } = sent("SaveBlogPost")[0] as { input: object };
    expect(JSON.parse(JSON.stringify(input))).not.toHaveProperty("titleEs");
  });

  it("previews the text, and locks a live post's address", async () => {
    show();
    await userEvent.click(
      (await row("Live")).getByRole("button", { name: "Edit" }),
    );
    expect(screen.getByLabelText("Address")).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Preview" }));
    expect(
      await screen.findByRole("heading", { name: "Heading" }),
    ).toBeVisible();
  });
});
