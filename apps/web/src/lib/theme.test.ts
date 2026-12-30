import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { APPLY_THEME, currentTheme, setTheme } from "./theme";

const css = readFileSync(
  join(process.cwd(), "src/app/styles/global.css"),
  "utf8",
);
const tokens = (block: string) =>
  Object.fromEntries(
    [...block.matchAll(/--color-([\w-]+):\s*(#[0-9a-f]{6});/g)].map((m) => [
      m[1]!,
      m[2]!,
    ]),
  );
const dark = tokens(/@theme \{[\s\S]*?\n\}/.exec(css)![0]);
const light = tokens(/\[data-theme="light"\] \{[\s\S]*?\n\}/.exec(css)![0]);

const luminance = (hex: string) =>
  [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i]!, 0);
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

describe("light mode", () => {
  it("replaces every colour the dark theme sets", () => {
    expect(Object.keys(light).sort()).toEqual(Object.keys(dark).sort());
  });
});

describe.each([
  ["dark", dark],
  ["light", light],
])("%s mode", (_name, theme) => {
  it.each(["ink-900", "ink-800", "ink-700"])("is readable on %s", (surface) => {
    for (const text of [
      "bone-100",
      "bone-200",
      "mute-400",
      "mute-500",
      "signal",
      "go",
      "caution",
      "abort",
      "info",
    ])
      expect(
        contrast(theme[text]!, theme[surface]!),
        text,
      ).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps button text readable, at rest and under the pointer", () => {
    for (const fill of ["signal", "bone-100"])
      expect(contrast(theme["ink-950"]!, theme[fill]!)).toBeGreaterThanOrEqual(
        4.5,
      );
  });
});

describe("the choice", () => {
  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.theme;
  });
  const reload = () => {
    delete document.documentElement.dataset.theme;
    new Function(APPLY_THEME)();
  };

  it("is dark until somebody chooses", () => {
    reload();
    expect(currentTheme()).toBe("dark");
  });

  it("survives a reload, both ways", () => {
    setTheme("light");
    reload();
    expect(currentTheme()).toBe("light");
    setTheme("dark");
    reload();
    expect(currentTheme()).toBe("dark");
  });
});
