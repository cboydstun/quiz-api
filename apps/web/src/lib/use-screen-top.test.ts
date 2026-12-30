import { expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { useScreenTop } from "./use-screen-top";

it("leaves the first screen to the browser, even one known late", () => {
  const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  const { rerender } = renderHook(
    ({ screen }: { screen?: string | null }) => useScreenTop(screen),
    { initialProps: {} },
  );
  rerender({ screen: "results" });
  expect(scrollTo).not.toHaveBeenCalled();
  rerender({ screen: "setup" });
  expect(scrollTo).toHaveBeenCalledOnce();
  rerender({ screen: null });
  expect(scrollTo).toHaveBeenCalledOnce();
});
