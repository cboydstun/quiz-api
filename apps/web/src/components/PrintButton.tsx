"use client";

import { Button } from "@/components/ds";

export function PrintButton({ label }: { label: string }) {
  return (
    <Button variant="outline" size="md" onClick={() => window.print()}>
      {label}
    </Button>
  );
}
