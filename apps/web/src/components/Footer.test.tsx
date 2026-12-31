import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import Footer from "./Footer";

it("links every way to practise, from every page", () => {
  render(<Footer />);
  const links = screen.getAllByRole("link").map((a) => a.getAttribute("href"));
  expect(links).toEqual(
    expect.arrayContaining([
      "/quiz",
      "/exam",
      "/trail",
      "/practice-test",
      "/practice",
    ]),
  );
});
