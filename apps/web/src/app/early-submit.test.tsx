import { act, type ComponentType } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { createRecordingClient } from "@/test-utils/apollo";
import { AuthProvider } from "@/contexts/AuthContext";
import { remembersDevice } from "@/lib/token";
import ForgotPasswordPage from "./forgot-password/page";
import LoginPage from "./login/page";
import RegisterPage from "./register/page";
import ResetPasswordPage from "./reset-password/page";

vi.spyOn(console, "error").mockImplementation(() => {});

/**
 * What the server sends, before any of the page's code runs. Pressed then, a
 * plain form put the password in the address.
 */
it.each<[string, ComponentType]>([
  ["/register", RegisterPage],
  ["/login", LoginPage],
  ["/forgot-password", ForgotPasswordPage],
  ["/reset-password", ResetPasswordPage],
])("%s cannot be sent before the page is ready", (_path, Page) => {
  const { Provider } = createRecordingClient(() => undefined);
  const page = document.createElement("div");
  page.innerHTML = renderToString(
    <Provider>
      <AuthProvider>
        <Page />
      </AuthProvider>
    </Provider>,
  );
  const form = page.querySelector("form")!;
  expect(form.getAttribute("method")).toBe("post");
  expect(form.querySelector('[type="submit"]')).toHaveProperty(
    "disabled",
    true,
  );
});

/** Filled in before the code runs, then taken over by it. */
async function takeOver(Page: ComponentType, before: (page: Element) => void) {
  const { Provider } = createRecordingClient(() => undefined);
  const tree = (
    <Provider>
      <AuthProvider>
        <Page />
      </AuthProvider>
    </Provider>
  );
  const page = document.body.appendChild(document.createElement("div"));
  page.innerHTML = renderToString(tree);
  before(page);
  await act(async () => void hydrateRoot(page, tree));
  return page;
}

it("keeps a device unremembered when that was chosen early", async () => {
  const page = await takeOver(LoginPage, (el) =>
    el.querySelector<HTMLInputElement>("#remember-me")!.click(),
  );
  expect(page.querySelector("#remember-me")).toHaveProperty("checked", false);
  expect(remembersDevice()).toBe(false);
});

it("keeps a new password typed early", async () => {
  window.__resetToken = "abc";
  const page = await takeOver(ResetPasswordPage, (el) => {
    el.querySelector<HTMLInputElement>("#new-password")!.value = "example-pass";
  });
  expect(page.querySelector("#new-password")).toHaveProperty(
    "value",
    "example-pass",
  );
});
