import { mount } from "@/lib/testing/dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { AnalyticsProvider, useAnalytics } from "./analytics-context";

// The shop counts visits without a consent banner: nothing about the visit may
// reach the device, and no booking may lead to the pages of a visit.

type Analytics = ReturnType<typeof useAnalytics>;

const open = () => {
  const held: { current: Analytics | null } = { current: null };
  const Page = () => {
    held.current = useAnalytics();
    return null;
  };
  const page = mount(
    <AnalyticsProvider storeSlug="velos">
      <Page />
    </AnalyticsProvider>,
  );
  assert.ok(held.current);
  return { analytics: held.current, leave: page.unmount };
};

test("a visit stays in memory, and a booking goes under an id of its own", async () => {
  const sent: Record<string, unknown>[] = [];
  const bodies: Blob[] = [];
  Object.defineProperty(navigator, "sendBeacon", {
    configurable: true,
    value: (_url: string, body: Blob) => bodies.push(body) > 0,
  });
  const { sessionStorage, localStorage } = window;
  // What an earlier version left in an open tab is not read any more.
  const OLD_ID = "00000000-0000-4000-8000-000000000001";
  sessionStorage.setItem("louez_analytics_session", OLD_ID);
  sessionStorage.setItem("louez_analytics_source", "whatsapp");
  const before = { session: { ...sessionStorage }, local: { ...localStorage } };
  Object.defineProperty(document, "referrer", {
    configurable: true,
    value: "https://chatgpt.com/c/a-private-conversation?user=42",
  });

  const first = open();
  first.analytics.trackPageView({ page: "home" });
  first.leave();
  const second = open();
  second.analytics.trackPageView({ page: "checkout" });
  second.analytics.trackEvent({
    eventType: "checkout_completed",
    reservationId: "booking-1",
    metadata: { total: 20 },
  });
  second.analytics.trackEvent({ eventType: "payment_initiated", metadata: { amount: 20 } });
  second.leave();
  for (const body of bodies) sent.push(JSON.parse(await body.text()));

  const [home, checkout, booking, payment] = sent;
  assert.notEqual(home?.sessionId, OLD_ID);
  assert.equal(home?.sessionId, checkout?.sessionId, "kept while moving around the shop");
  assert.equal(home?.sessionId, payment?.sessionId);
  assert.equal(home?.source, undefined);
  assert.equal(home?.referrer, "https://chatgpt.com", "the site, never the page");

  assert.notEqual(booking?.sessionId, home?.sessionId);
  assert.deepEqual(booking?.metadata, {
    total: 20,
    reservationId: "booking-1",
    aiAssistant: "chatgpt",
  });
  assert.deepEqual({ session: { ...sessionStorage }, local: { ...localStorage } }, before);
  assert.equal(document.cookie, "");
});
