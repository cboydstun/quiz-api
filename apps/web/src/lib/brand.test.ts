import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";
import { BRAND_COLORS, MARK_PATH } from "./brand";
import { publisher } from "./json-ld";
import { SITE_NAME } from "./site";

// vitest runs from apps/web.
const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

/**
 * The share cards once carried their own orange, close enough to the site's
 * that nobody noticed. Everything that has to copy the brand instead of
 * referencing it is held to the original here.
 */
describe("brand", () => {
  it.each(Object.entries(BRAND_COLORS))(
    "%s matches its token in global.css",
    (token, hex) => {
      expect(read("src/app/styles/global.css")).toContain(
        `--color-${token}: ${hex};`,
      );
    },
  );

  it("draws icon.svg from the shared path and colours", () => {
    const svg = read("src/app/icon.svg");
    expect(svg).toContain(MARK_PATH);
    expect(svg).toContain(BRAND_COLORS.signal);
    expect(svg).toContain(BRAND_COLORS["ink-900"]);
  });

  it("lists only manifest icons that exist", () => {
    const { name, icons = [] } = manifest();
    expect(name).toBe(SITE_NAME);
    expect(icons.length).toBeGreaterThan(0);
    for (const icon of icons) {
      expect(existsSync(join(process.cwd(), "public", icon.src))).toBe(true);
    }
  });

  it("gives search engines an absolute URL to a logo that exists", () => {
    const logo = new URL(publisher().logo);
    expect(logo.protocol).toMatch(/^https?:$/);
    expect(existsSync(join(process.cwd(), "public", logo.pathname))).toBe(true);
  });
});
