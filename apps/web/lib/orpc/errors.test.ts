import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import { ORPCError } from "@orpc/client";

import { apiErrorMessageKey, apiErrorText, isConnectionError } from "./errors";

const initialNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");

const setOnline = (onLine: boolean) =>
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { onLine } });

afterEach(() => {
  if (initialNavigator) Object.defineProperty(globalThis, "navigator", initialNavigator);
});

const t = Object.assign((key: string) => key, { has: () => true });

describe("a save without network", () => {
  it("says the change is not saved yet", () => {
    setOnline(false);
    const error = new Error("aborted");
    assert.equal(apiErrorText(error, t, "saveFailed"), "offlineNotSaved");
    assert.equal(
      apiErrorMessageKey(error, () => true),
      "errors.offlineNotSaved",
    );
  });

  it("recognises a server out of reach while the browser thinks it is online", () => {
    setOnline(true);
    assert.equal(isConnectionError(new TypeError("Failed to fetch")), true);
    assert.equal(isConnectionError(new TypeError("Load failed")), true);
    assert.equal(isConnectionError(new TypeError("x is undefined")), false);
  });

  it("keeps the server's own answer", () => {
    setOnline(false);
    const error = new ORPCError("BAD_REQUEST", { message: "errors.customerNotFound" });
    assert.equal(apiErrorText(error, t), "customerNotFound");
  });
});
