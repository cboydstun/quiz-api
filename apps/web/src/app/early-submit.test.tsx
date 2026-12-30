import type { ComponentType } from "react";
import { renderToString } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { createRecordingClient } from "@/test-utils/apollo";
import { AuthProvider } from "@/contexts/AuthContext";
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
