import { expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import es from "@/content/bank.es.json";
import zh from "@/content/bank.zh.json";

const nav = vi.hoisted(() => ({ pathname: "/es/quiz" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname }));

import { useBankText } from "./use-locale";

const TEXT = "A clear night with little or no wind";

function Shown() {
  const { ready, bankText } = useBankText();
  return <p>{ready ? bankText(TEXT) : "loading"}</p>;
}

it("changes bank with the language, and never shows the other one's", async () => {
  const { rerender } = render(<Shown />);
  expect(await screen.findByText(es[TEXT])).toBeVisible();

  nav.pathname = "/zh/quiz";
  rerender(<Shown />);
  expect(screen.queryByText(es[TEXT])).not.toBeInTheDocument();
  expect(await screen.findByText(zh[TEXT])).toBeVisible();

  nav.pathname = "/es/quiz";
  rerender(<Shown />);
  expect(screen.getByText(es[TEXT])).toBeVisible();
});
