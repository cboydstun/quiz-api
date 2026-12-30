/**
 * Draws the icon files from the mark in `src/lib/brand.ts`. Run it after
 * changing the mark or its colours, and commit what it writes:
 *
 *   pnpm --filter @quiz/web brand:assets
 */
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { ImageResponse } from "next/og";
// Classic JSX under tsx needs React in scope.
import React from "react";
import { BRAND_COLORS, MARK_PATH, MARK_VIEWBOX } from "../src/lib/brand";

const out = (path: string) =>
  fileURLToPath(new URL(`../${path}`, import.meta.url));

/** `markSize` is the width of the 16-unit grid, which has a 1-unit margin. */
async function png(size: number, markSize: number): Promise<Buffer> {
  const image = new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: BRAND_COLORS["ink-900"],
      }}
    >
      <svg width={markSize} height={markSize} viewBox={MARK_VIEWBOX}>
        <path d={MARK_PATH} fill={BRAND_COLORS.signal} />
      </svg>
    </div>,
    { width: size, height: size },
  );
  return Buffer.from(await image.arrayBuffer());
}

/** An .ico is a directory of images; every current browser accepts PNG ones. */
function ico(images: { size: number; data: Buffer }[]): Buffer {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);

  let offset = header.length;
  images.forEach(({ size, data }, i) => {
    const entry = 6 + 16 * i;
    header.writeUInt8(size, entry);
    header.writeUInt8(size, entry + 1);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(data.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...images.map(({ data }) => data)]);
}

async function main() {
  await mkdir(out("public"), { recursive: true });

  await writeFile(
    out("src/app/icon.svg"),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${MARK_VIEWBOX}">` +
      `<path fill="${BRAND_COLORS["ink-900"]}" d="M0 0h16v16H0z"/>` +
      `<path fill="${BRAND_COLORS.signal}" d="${MARK_PATH}"/></svg>\n`,
  );

  const tabIcons = [];
  for (const size of [16, 32, 48]) {
    tabIcons.push({ size, data: await png(size, size) });
  }
  await writeFile(out("src/app/favicon.ico"), ico(tabIcons));

  await writeFile(out("src/app/apple-icon.png"), await png(180, 128));

  // Android may crop these to a circle of 80% of the width. The mark has to fit
  // corner to corner inside it, so it takes 56% of the tile (64% with margin).
  for (const size of [192, 512]) {
    await writeFile(
      out(`public/logo-${size}.png`),
      await png(size, Math.round(size * 0.64)),
    );
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
