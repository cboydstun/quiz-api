import type { MetadataRoute } from "next";
import { BRAND_COLORS } from "@/lib/brand";
import { SITE_NAME } from "@/lib/site";

/**
 * Names and icons for a home-screen shortcut. `display: "browser"` is
 * deliberate: this is a website, not an installable app.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE_NAME,
    short_name: SITE_NAME,
    start_url: "/",
    display: "browser",
    background_color: BRAND_COLORS["ink-900"],
    theme_color: BRAND_COLORS["ink-900"],
    icons: [192, 512].flatMap((size) =>
      (["any", "maskable"] as const).map((purpose) => ({
        src: `/logo-${size}.png`,
        sizes: `${size}x${size}`,
        type: "image/png",
        purpose,
      })),
    ),
  };
}
