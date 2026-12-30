import { MARK_PATH, MARK_VIEWBOX } from "@/lib/brand";
import { SITE_NAME } from "@/lib/site";
import { cn } from "../cn";

export interface LogoProps {
  className?: string;
}

/** The mark alone. Decorative: whatever sits beside it carries the name. */
export function LogoMark({ className }: LogoProps) {
  return (
    <svg
      viewBox={MARK_VIEWBOX}
      aria-hidden="true"
      className={cn("size-4 flex-none fill-signal", className)}
    >
      <path d={MARK_PATH} />
    </svg>
  );
}

/**
 * The mark and the wordmark. Keep the mark at 16px and the gap at 8px: the
 * navbar has only a few pixels to spare on a small phone.
 */
export function Logo({ className }: LogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark />
      <span className="font-display text-sm font-semibold uppercase tracking-label whitespace-nowrap text-bone-100">
        {SITE_NAME}
      </span>
    </span>
  );
}
