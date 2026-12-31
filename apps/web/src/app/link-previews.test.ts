import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { metadata as quiz } from "./quiz/layout";

it("gives a shared page its own title, and the picture", () => {
  expect(quiz.twitter?.title).toBe(
    "Part 107 Quiz: Timed Practice, Answers Explained",
  );
  expect(quiz.openGraph?.images).toBeTruthy();
  expect(quiz.twitter?.images).toBeTruthy();
});

// Setting openGraph by hand drops the site's picture without an error. The
// root layout holds the defaults, a score card draws its own picture, and a
// post adds its dates to what linkPreview gave it.
it("leaves no page setting its preview by hand", () => {
  const src = join(__dirname, "..");
  const byHand = readdirSync(src, { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/.test(file) && !file.includes(".test."))
    .filter((file) =>
      /^\s*openGraph:/m.test(readFileSync(join(src, file), "utf8")),
    );
  expect(byHand.sort()).toEqual([
    "app/layout.tsx",
    "lib/i18n/metadata.ts",
    "views/BlogPostView.tsx",
    "views/ShareView.tsx",
  ]);
});
