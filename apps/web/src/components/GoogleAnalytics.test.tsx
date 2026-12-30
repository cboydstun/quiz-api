import { afterEach, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { setPathname } from "../../vitest.setup";
import GoogleAnalytics from "./GoogleAnalytics";

afterEach(() => {
  delete window.gtag;
  vi.unstubAllEnvs();
});

it("reports each move with its own address, and leaves the first page to the layout", () => {
  vi.stubEnv("NEXT_PUBLIC_GA_MEASUREMENT_ID", "G-TEST");
  const gtag = vi.fn();
  window.gtag = gtag;
  setPathname("/quiz");
  const { rerender } = render(<GoogleAnalytics />);
  expect(gtag).not.toHaveBeenCalled();

  setPathname("/exam");
  rerender(<GoogleAnalytics />);
  expect(gtag).toHaveBeenCalledExactlyOnceWith("config", "G-TEST", {
    page_location: `${window.location.origin}/exam`,
    page_path: "/exam",
  });
});
