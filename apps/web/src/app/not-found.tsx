import type { Metadata } from "next";
import { DeadEnd } from "@/components/DeadEnd";

export const metadata: Metadata = { title: "Page Not Found" };

export default function NotFound() {
  return (
    <DeadEnd
      kicker="Off Route"
      title="There is no page at this address"
      body="The link may be old or mistyped. If somebody shared a score with you, the end of the link may be missing."
    />
  );
}
