import "@/lib/testing/install-dom";
// Before the actions, which build the oRPC client with the `fetch` it finds.
import { setFetchHandler } from "@/lib/testing/fake-fetch";

import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { afterEach, beforeEach, mock, test } from "node:test";
import { pathToFileURL } from "node:url";
import { act, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";

import { PublicEnvProvider } from "@/components/shared/public-env-provider";
import { StoreProvider } from "@/contexts/store-context";
import { mount, settle } from "@/lib/testing/dom";
import { publicEnvSchema } from "@/lib/validators/validator.public-env";
import messages from "@/messages/en.json";

import type { PendingHomeReservation } from "./home-types";

// The phone's home: a request is answered where it is read, asked once before
// it is booked; what is late is one call away; the first hand-over stands out.

let refreshed = 0;
mock.module("next/navigation", {
  namedExports: { useRouter: () => ({ refresh: () => (refreshed += 1), push: () => {} }) },
});
mock.module(pathToFileURL(createRequire(import.meta.url).resolve("posthog-js/react")).href, {
  namedExports: { usePostHog: () => ({ capture: () => {} }) },
});
mock.module("@/lib/product-analytics/reservation-analytics-client", {
  namedExports: {
    captureReservationActionStarted: () => {},
    captureReservationActionFailed: () => {},
  },
});

const words = messages.dashboard.home.phone;
const actions = messages.dashboard.reservations;
const NOW = new Date("2031-06-10T06:00:00Z");

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify({ json: body }), {
    status,
    headers: { "content-type": "application/json" },
  });

let fails: boolean;
let sent: Array<Record<string, unknown>>;
beforeEach(() => {
  refreshed = 0;
  fails = false;
  sent = [];
  setFetchHandler(async (request) => {
    if (!request.url.endsWith("/updateStatus")) return json(null);
    const { json: input } = await request.json();
    sent.push(input);
    return fails
      ? json({ defined: false, code: "INTERNAL_SERVER_ERROR", status: 500, message: "down" }, 500)
      : json({ warnings: [] });
  });
});

let unmount: (() => void) | null = null;
afterEach(() => {
  unmount?.();
  unmount = null;
});

const show = async (children: ReactNode) => {
  const mounted = mount(
    <PublicEnvProvider
      config={publicEnvSchema.parse({
        NEXT_PUBLIC_APP_URL: "https://app.louez.test",
        NEXT_PUBLIC_APP_DOMAIN: "louez.test",
      })}
    >
      <NextIntlClientProvider locale="en" timeZone="Europe/Berlin" messages={messages}>
        <StoreProvider
          storeId="store_home"
          currency="EUR"
          country="DE"
          timezone="Europe/Berlin"
          storeSlug="home"
          storeName="Home"
        >
          <QueryClientProvider
            client={
              new QueryClient({
                defaultOptions: {
                  queries: { retry: false, gcTime: Infinity },
                  mutations: { gcTime: Infinity },
                },
              })
            }
          >
            {children}
          </QueryClientProvider>
        </StoreProvider>
      </NextIntlClientProvider>
    </PublicEnvProvider>,
  );
  unmount = mounted.unmount;
  await settle();
  return mounted.container;
};

const buttons = (label: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].filter(
    (element) => element.textContent?.trim() === label,
  );
const press = async (button: HTMLButtonElement | undefined) => {
  assert.ok(button);
  await act(async () => button.click());
  await settle();
};

const request: PendingHomeReservation = {
  id: "res_home_0000000001",
  number: "1",
  status: "pending",
  startDate: new Date("2031-06-14T07:00:00Z"),
  endDate: new Date("2031-06-16T07:00:00Z"),
  createdAt: NOW,
  urgency: null,
  totalAmount: "80.00",
  customer: { firstName: "Ada", lastName: "Lovelace", email: "ada@example.test" },
  items: [
    { id: "i1", quantity: 2, product: { name: "Trailer" } },
    { id: "i2", quantity: 1, product: null, productSnapshot: { name: "Straps" } },
  ],
};

const showRequests = async (canWrite = true) => {
  const { HomePhoneRequests } = await import("./home-phone-requests");
  return show(
    <HomePhoneRequests pending={[request]} count={1} pastCount={0} canWrite={canWrite} isNext />,
  );
};

test("accepting asks once, sends, and the page reads itself again", async () => {
  const container = await showRequests();
  assert.ok(container.textContent?.includes("2 × Trailer, Straps"));
  await press(buttons(actions.phone.accept)[0]);
  assert.deepEqual(sent, []);
  await press(buttons(actions.phone.accept).at(-1));
  assert.deepEqual(sent, [{ id: request.id, status: "confirmed" }]);
  assert.equal(refreshed, 1);
});

test("a failed accept leaves the request to answer again", async () => {
  fails = true;
  await showRequests();
  await press(buttons(actions.phone.accept)[0]);
  await press(buttons(actions.phone.accept).at(-1));
  assert.equal(sent.length, 1);
  assert.equal(refreshed, 0);
  assert.equal(buttons(actions.phone.accept)[0]?.disabled, false);
});

test("a member who may not write reads the request and cannot answer it", async () => {
  await showRequests(false);
  assert.equal(buttons(actions.phone.accept)[0]?.disabled, true);
  assert.equal(buttons(actions.counter.action.decline)[0]?.disabled, true);
});

test("what is late says since when, its customer called in the store's country", async () => {
  const { HomePhoneOverdue } = await import("./home-phone-overdue");
  const container = await show(
    <HomePhoneOverdue
      rows={[
        {
          ...request,
          overdueKind: "return",
          dueAt: new Date("2031-06-09T16:00:00Z"),
          customer: { ...request.customer, phone: "0171 3920013" },
        },
      ]}
      total={3}
      now={NOW}
    />,
  );
  assert.ok(container.querySelector('a[href="tel:+491713920013"]'));
  assert.match(container.textContent ?? "", /yesterday, 18:00|yesterday, 6:00/i);
  assert.ok(container.textContent?.includes(words.showAll.replace("{count}", "3")));
});

test("the day lists returns and pickups, the first one in the store's colour", async () => {
  const { HomePhoneAgenda } = await import("./home-phone-agenda");
  const container = await show(
    <HomePhoneAgenda
      entries={[
        { kind: "return", at: NOW, reservation: { ...request, id: "back" } },
        { kind: "departure", at: NOW, reservation: { ...request, preparedAt: null } },
      ]}
      hasHandledToday={false}
      nextActivity={null}
      showPlaces={false}
      showPreparation
    />,
  );
  const [first, second] = container.querySelectorAll('[data-attr^="home.phone-"]');
  assert.equal(first?.textContent, words.takeBack);
  assert.match(first?.className ?? "", /store-accent/);
  assert.equal(second?.textContent, actions.counter.primary.handOver);
  assert.doesNotMatch(second?.className ?? "", /store-accent/);
  assert.ok(container.textContent?.includes(messages.dashboard.home.activity.notPrepared));
});
