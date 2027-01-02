import "@/lib/testing/install-dom";
// Before the list, which builds the oRPC client with the `fetch` it finds.
import { setFetchHandler } from "@/lib/testing/fake-fetch";

import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { act } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";

import { PublicEnvProvider } from "@/components/shared/public-env-provider";
import { StoreProvider } from "@/contexts/store-context";
import { mount } from "@/lib/testing/dom";
import { publicEnvSchema } from "@/lib/validators/validator.public-env";
import messages from "@/messages/en.json";

// The phone's days: what is late first, each pickup and return from today on
// with what is still open, and a list that failed to load never reads as empty.

const NOW = new Date("2031-06-10T06:00:00Z");
const words = messages.dashboard.reservations.days;

const row = (id: string, over: Record<string, unknown>) => ({
  id,
  number: id,
  status: "confirmed",
  startDate: "2031-06-10T07:00:00.000Z",
  endDate: "2031-06-12T07:00:00.000Z",
  subtotalAmount: "80.00",
  depositAmount: "0.00",
  totalAmount: "80.00",
  rentalPaid: "0.00",
  currency: "EUR",
  customer: { id: "c", firstName: "Ada", lastName: id, email: "ada@example.test" },
  items: [
    {
      id: "i",
      quantity: 1,
      isCustomItem: false,
      productSnapshot: { name: "Trailer" },
      product: null,
    },
  ],
  payments: [],
  ...over,
});

let fails: boolean;
let unmount: (() => void) | null = null;
beforeEach(() => {
  fails = false;
  window.matchMedia = ((query: string) => ({
    matches: query === "(max-width: 767px)",
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  setFetchHandler(async (request) => {
    const url = decodeURIComponent(request.url);
    const body = request.method === "POST" ? await request.text() : url;
    if (fails) return new Response("{}", { status: 500 });
    const items = body.includes("overdue")
      ? [
          row("Late", {
            status: "ongoing",
            startDate: "2031-06-01T07:00:00.000Z",
            endDate: "2031-06-09T16:00:00.000Z",
          }),
        ]
      : [
          row("Today", {}),
          row("Asked", { status: "pending", startDate: "2031-06-11T07:00:00.000Z" }),
        ];
    return new Response(
      JSON.stringify({
        json: { items, totalCount: items.length, counts: {}, nextCursor: null },
        // oRPC's own marks for the dates.
        meta: items.flatMap((_, index) => [
          [1, "items", index, "startDate"],
          [1, "items", index, "endDate"],
        ]),
      }),
      { headers: { "content-type": "application/json" } },
    );
  });
});
afterEach(() => {
  unmount?.();
  unmount = null;
});

const show = async (onShowEarlier = () => {}) => {
  const { ReservationsPhoneDays } = await import("./reservations-phone-days");
  const mounted = mount(
    <PublicEnvProvider
      config={publicEnvSchema.parse({
        NEXT_PUBLIC_APP_URL: "https://app.louez.test",
        NEXT_PUBLIC_APP_DOMAIN: "louez.test",
      })}
    >
      <NextIntlClientProvider locale="en" timeZone="Europe/Berlin" now={NOW} messages={messages}>
        <StoreProvider
          storeId="store_days"
          currency="EUR"
          country="DE"
          timezone="Europe/Berlin"
          storeSlug="days"
          storeName="Days"
        >
          <QueryClientProvider
            client={
              new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
            }
          >
            <ReservationsPhoneDays returnTo={null} onShowEarlier={onShowEarlier} />
          </QueryClientProvider>
        </StoreProvider>
      </NextIntlClientProvider>
    </PublicEnvProvider>,
  );
  unmount = mounted.unmount;
  // Two lists load, in as many rounds as the machine takes: wait for the placeholder to go.
  for (
    let attempt = 0;
    attempt < 250 && mounted.container.querySelector("[aria-busy]");
    attempt++
  ) {
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
  }
  assert.equal(mounted.container.querySelector("[aria-busy]"), null, "the lists have loaded");
  return mounted.container;
};

test("late first, then today, each row with what is still open", async () => {
  let earlier = 0;
  const container = await show(() => (earlier += 1));
  const headings = [...container.querySelectorAll("h2")].map((heading) => heading.textContent);
  assert.equal(headings[0], words.overdueSince.replace("{day}", "yesterday"));
  assert.match(headings[1] ?? "", /^Today/);
  const rows = [...container.querySelectorAll("li")].map((element) => element.textContent ?? "");
  assert.match(rows[0] ?? "", /Ada Late/);
  assert.match(rows[1] ?? "", /Ada Today.*80\.00 due/);
  assert.match(rows[2] ?? "", new RegExp(`Ada Asked.*${words.stillRequest}`));
  await act(async () =>
    container.querySelector<HTMLButtonElement>('[data-attr="reservations.phone-earlier"]')?.click(),
  );
  assert.equal(earlier, 1);
});

test("a list that failed to load offers to try again, never an empty day", async () => {
  fails = true;
  const container = await show();
  assert.ok(container.textContent?.includes(messages.errors.tryAgain));
  assert.equal(container.textContent?.includes(words.nothingAhead), false);
});
