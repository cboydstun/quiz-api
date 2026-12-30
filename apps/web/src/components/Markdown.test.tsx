import { expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import Markdown from "./Markdown";

it("never renders markup or script links from a post", () => {
  const { container } = render(
    <Markdown>
      {
        '# Top\n\n<script>alert(1)</script>\n\n<img src=x onerror="alert(1)">\n\n[bad](javascript:alert(1)) [site](/exam) [out](https://www.faa.gov)'
      }
    </Markdown>,
  );
  expect(container.querySelector("script, img, h1")).toBeNull();
  expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Top");
  expect(container.innerHTML).not.toContain('href="javascript');
  expect(screen.getByRole("link", { name: "site" })).toHaveAttribute(
    "href",
    "/exam",
  );
});
