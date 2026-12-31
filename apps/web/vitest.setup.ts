import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// next/navigation has no router context outside the App Router runtime.
export const routerMock = {
  push: vi.fn(),
  replace: vi.fn(),
  back: vi.fn(),
  forward: vi.fn(),
  refresh: vi.fn(),
  prefetch: vi.fn(),
};

/** The address pages see. A test of a Spanish page sets it. */
let pathname = "/";

export function setPathname(value: string): void {
  pathname = value;
}

vi.mock("next/navigation", () => ({
  useRouter: () => routerMock,
  usePathname: () => pathname,
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

/**
 * jsdom does not implement matchMedia at all, so anything that reads it throws
 * rather than degrading. Defaults to "no preference"; a test that cares calls
 * `setReducedMotion(true)`.
 */
let reducedMotion = false;

export function setReducedMotion(value: boolean): void {
  reducedMotion = value;
}

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: query.includes("prefers-reduced-motion: reduce") && reducedMotion,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }),
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  reducedMotion = false;
  pathname = "/";
  Object.values(routerMock).forEach((fn) => fn.mockClear());
});

/** jsdom has none. This one sees nothing; a test that cares stubs its own. */
window.IntersectionObserver = class {
  readonly root = null;
  readonly rootMargin = "";
  readonly scrollMargin = "";
  readonly thresholds = [];
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
};

// jsdom has no layout, so it only prints that scrolling is not implemented.
window.scrollTo = () => {};
