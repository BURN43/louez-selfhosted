import "@/lib/testing/install-dom";
// Before the view, whose test badge builds the oRPC client with the `fetch` it finds.
import { setFetchHandler } from "@/lib/testing/fake-fetch";

import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { act, type ComponentProps } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";

import { PublicEnvProvider } from "@/components/shared/public-env-provider";
import { StoreProvider } from "@/contexts/store-context";
import { mount, settle } from "@/lib/testing/dom";
import { publicEnvSchema } from "@/lib/validators/validator.public-env";
import messages from "@/messages/en.json";

// A booking on a phone: the customer's number is dialled with the store's own
// country, a member who may not write reads why a button is off, and a request
// is turned down right beside being accepted.

Object.assign(globalThis, { self: window, location: window.location });
setFetchHandler(
  async () =>
    new Response(JSON.stringify({ json: { reservation: null } }), {
      status: 200,
      headers: { "content-type": "application/json" },
    }),
);

const words = messages.dashboard.reservations;
const loadView = () => import("./reservation-phone-view");
const loadContext = () => import("./reservation-page-context");

let unmount: (() => void) | null = null;
afterEach(() => {
  unmount?.();
  unmount = null;
});

const point = {
  id: "deposit",
  icon: "deposit",
  label: "Deposit",
  action: "record-deposit",
  actionLabel: "Record",
};

const render = async (patch: Record<string, unknown> = {}, onReject?: () => void) => {
  const { ReservationPhoneView, ReservationPhoneBar } = await loadView();
  const { ReservationPageProvider } = await loadContext();
  const calls: string[] = [];
  const value = {
    reservation: {
      id: "res_phone",
      status: "confirmed",
      startDate: "2031-06-10T07:00:00Z",
      endDate: "2031-06-12T07:00:00Z",
      outboundMethod: "store",
      returnMethod: "store",
      customer: { firstName: "Ada", lastName: "Lovelace", phone: "0171 3920013" },
      items: [{ id: "i1", quantity: 1, productSnapshot: { name: "Trailer", images: [] } }],
    },
    readOnly: false,
    canWrite: true,
    currency: "EUR",
    timezone: "Europe/Berlin",
    now: new Date("2031-06-10T06:00:00Z"),
    format: {
      t: (key: string) => key,
      money: (amount: number) => `€${amount}`,
      time: () => "09:00",
      fullDateTime: () => "",
      length: () => "2 days",
    },
    model: {
      phase: "confirmed-today",
      points: [point],
      pointsHeading: "",
      primary: { kind: "pickup", label: "Hand over · 1 open" },
      secondary: null,
    },
    figures: {
      rentalTotal: 80,
      rentalPaid: 80,
      rentalDue: 0,
      deposit: { amount: 100, collected: 0 },
    },
    shortcuts: {},
    settled: { identity: null, rental: null, deposit: null, contract: null, inspection: null },
    primaryPending: false,
    runPrimary: () => calls.push("primary"),
    run: (action: string) => calls.push(action),
    openLedger: () => calls.push("ledger"),
    ...patch,
  } as unknown as ComponentProps<typeof ReservationPageProvider>["value"];
  const mounted = mount(
    <PublicEnvProvider
      config={publicEnvSchema.parse({
        NEXT_PUBLIC_APP_URL: "https://app.louez.test",
        NEXT_PUBLIC_APP_DOMAIN: "louez.test",
      })}
    >
      <NextIntlClientProvider locale="en" timeZone="Europe/Berlin" messages={messages}>
        <StoreProvider
          storeId="store_phone"
          currency="EUR"
          country="DE"
          storeSlug="phone-store"
          storeName="Phone store"
        >
          <QueryClientProvider
            client={
              new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
            }
          >
            <ReservationPageProvider value={value}>
              <ReservationPhoneView detailsOpen={false} onDetailsOpenChange={() => {}} />
              <ReservationPhoneBar onReject={onReject} onBeforePrimary={() => {}} />
            </ReservationPageProvider>
          </QueryClientProvider>
        </StoreProvider>
      </NextIntlClientProvider>
    </PublicEnvProvider>,
  );
  unmount = mounted.unmount;
  await settle();
  const button = (label: string) =>
    Array.from(mounted.container.querySelectorAll<HTMLButtonElement>("button")).find(
      (candidate) => candidate.textContent?.trim() === label,
    );
  return { container: mounted.container, button, calls };
};

test("a number without a prefix is called in the store's country", async () => {
  const { container } = await render();
  const links = Array.from(container.querySelectorAll("a")).map((link) =>
    link.getAttribute("href"),
  );
  assert.ok(links.includes("tel:+491713920013"));
  assert.ok(links.includes("https://wa.me/491713920013"));
});

test("an open point runs its action", async () => {
  const { button, calls } = await render();
  act(() => button("payment.record")?.click());
  assert.deepEqual(calls, ["record-deposit"]);
});

test("a member who may not write cannot record, and reads why", async () => {
  const { container, button, calls } = await render({ canWrite: false });
  assert.equal(button("payment.record")?.disabled, true);
  act(() => button("payment.record")?.click());
  assert.deepEqual(calls, []);
  assert.ok(container.textContent?.includes(words.counter.disabled.readOnly));
});

test("decline stands beside accept, and accepting under a shortage keeps its warning", async () => {
  let rejected = 0;
  const accept = (warning: boolean) => ({
    model: {
      phase: "pending",
      points: [],
      primary: { kind: "accept", label: "Accept anyway", warning },
      secondary: null,
    },
  });
  const plain = await render(accept(false), () => (rejected += 1));
  assert.ok(plain.button(words.phone.accept));
  act(() => plain.button(words.counter.action.decline)?.click());
  assert.equal(rejected, 1);
  unmount?.();
  const short = await render(accept(true), () => {});
  assert.ok(short.button("Accept anyway"));
});

test("a checked identity shows its check, and can be taken back", async () => {
  const { container, button, calls } = await render({
    settled: {
      identity: { at: new Date("2031-06-10T05:55:00Z"), by: "Ada L." },
      rental: null,
      deposit: null,
      contract: null,
      inspection: null,
    },
    format: {
      t: (key: string) => key,
      money: (amount: number) => `€${amount}`,
      isToday: () => true,
      time: () => "09:00",
      fullDateTime: () => "",
      length: () => "2 days",
    },
  });
  assert.ok(container.querySelector(`[aria-label="${words.phone.done}"]`));
  act(() => button("phone.undo")?.click());
  assert.deepEqual(calls, ["uncheck-identity"]);
});
