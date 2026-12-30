import { expect, it } from "vitest";
import { clearToken, readToken, rememberDevice, storeToken } from "./token";

it("keeps the token in the tab alone on a device not to be remembered", () => {
  storeToken("old");
  rememberDevice(false);
  storeToken("new");
  expect(readToken()).toBe("new");
  // Nothing is left behind for whoever opens the browser next.
  expect(localStorage.getItem("token")).toBeNull();

  rememberDevice(true);
  storeToken("again");
  expect(localStorage.getItem("token")).toBe("again");
  expect(sessionStorage.getItem("token")).toBeNull();
  clearToken();
  expect(readToken()).toBeNull();
});
