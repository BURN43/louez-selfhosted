import assert from "node:assert/strict";
import { test } from "node:test";

import { EMBED_MODE_HEADER } from "@/lib/embed/util.embed-request";
import { HANDOFF_ROUTE_HEADER } from "@/lib/handoffs/handoff-privacy";

import { clientTrackingFor } from "./util.client-tracking";

const tracking = (headers: Record<string, string>, isNativeApp: boolean) =>
  clientTrackingFor({
    headers: new Headers(headers),
    isPublicDemo: false,
    inDemoStore: false,
    isNativeApp,
  });

const ALL = { clientLog: true, productAnalytics: true, marketingTrackers: true };

test("a browser's page loads PostHog and the marketing trackers", () => {
  assert.deepEqual(tracking({}, false), ALL);
});

test("a store's page and its widget leave both to the visitor's consent", () => {
  const locked = { ...ALL, productAnalytics: false, marketingTrackers: false };
  for (const isNativeApp of [false, true]) {
    assert.deepEqual(tracking({ "x-store-slug": "velo-brest" }, isNativeApp), locked);
    assert.deepEqual(tracking({ [EMBED_MODE_HEADER]: "1" }, isNativeApp), locked);
  }
});

test("the Louez app keeps PostHog and loads no marketing tracker; a handoff loads nothing", () => {
  assert.deepEqual(tracking({}, true), { ...ALL, marketingTrackers: false });
  assert.deepEqual(tracking({ [HANDOFF_ROUTE_HEADER]: "1" }, true), {
    clientLog: false,
    productAnalytics: false,
    marketingTrackers: false,
  });
});
