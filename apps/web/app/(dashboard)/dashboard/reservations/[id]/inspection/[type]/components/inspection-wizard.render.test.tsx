import "@/lib/testing/install-dom";

import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";
import { act } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";

import { toastManager } from "@louez/ui";

import { PublicEnvProvider } from "@/components/shared/public-env-provider";
import { StoreProvider } from "@/contexts/store-context";
import { mount, settle } from "@/lib/testing/dom";
import { publicEnvSchema } from "@/lib/validators/validator.public-env";
import messages from "@/messages/en.json";

// The protocol on a phone: its own button under the thumb says what was found,
// saves it once, and a save that fails keeps everything entered. Coming back,
// each item shows how it left. The mutations are replaced.

const pushes: string[] = [];
mock.module("next/navigation", {
  namedExports: {
    useRouter: () => ({
      refresh: () => {},
      push: (href: string) => pushes.push(href),
      back: () => {},
    }),
    usePathname: () => "/dashboard/reservations/res_1/inspection/return",
  },
});

const created: Array<{ items: Array<{ overallCondition: string; notes: string | null }> }> = [];
let refusal: Error | null = null;
mock.module("@/lib/queries/inspections.queries", {
  namedExports: {
    inspectionsMutations: {
      create: () => ({
        mutationFn: async (input: (typeof created)[number]) => {
          created.push(input);
          if (refusal) throw refusal;
          return { inspectionId: "ins_1" };
        },
      }),
      complete: () => ({ mutationFn: async () => ({ repairDowntimeSuggestion: null }) }),
    },
  },
});

// The upload client ships for the browser only: Node cannot load it, and no photo is added here.
mock.module("@/hooks/use-image-upload", {
  namedExports: {
    useImageUpload: () => ({
      uploadImage: () => Promise.reject(new Error("No upload in this test")),
      deleteImage: () => Promise.resolve(),
      isUploading: false,
    }),
  },
});

const words = messages.dashboard.settings.inspection;
let toasts: unknown[];
let unmount: (() => void) | null = null;
beforeEach(() => {
  created.length = 0;
  pushes.length = 0;
  refusal = null;
  toasts = [];
  mock.method(toastManager, "add", (toast: { title?: unknown }) => {
    toasts.push(toast.title);
    return "toast";
  });
});
afterEach(() => {
  unmount?.();
  unmount = null;
  mock.restoreAll();
});

const item = (id: string, name: string) => ({
  id,
  reservationItemId: id,
  quantity: 1,
  productUnitId: null,
  unitIdentifier: null,
  product: { id: `p_${id}`, name, images: [] },
});

const show = async () => {
  const { InspectionWizard } = await import("./inspection-wizard");
  const mounted = mount(
    <PublicEnvProvider
      config={publicEnvSchema.parse({
        NEXT_PUBLIC_APP_URL: "https://app.louez.test",
        NEXT_PUBLIC_APP_DOMAIN: "louez.test",
      })}
    >
      <NextIntlClientProvider locale="en" timeZone="Europe/Berlin" messages={messages}>
        <StoreProvider
          storeId="store_1"
          currency="EUR"
          country="DE"
          timezone="Europe/Berlin"
          storeSlug="s"
          storeName="S"
        >
          <QueryClientProvider client={new QueryClient()}>
            <InspectionWizard
              reservationId="res_1"
              reservationNumber="1"
              customerName="Ada Lovelace"
              type="return"
              dueAt={new Date("2031-06-10T07:00:00Z")}
              items={[
                {
                  ...item("a", "Trailer"),
                  departure: {
                    condition: "fair",
                    notes: "Scratch on the left",
                    photos: [{ id: "ph", url: "/files/out.webp", thumbnailUrl: null }],
                  },
                },
                item("b", "Plate"),
              ]}
              requireSignature={false}
              maxPhotosPerItem={10}
            />
          </QueryClientProvider>
        </StoreProvider>
      </NextIntlClientProvider>
    </PublicEnvProvider>,
  );
  unmount = mounted.unmount;
  await settle();
  return mounted.container;
};

const press = async (element: HTMLElement | null | undefined) => {
  assert.ok(element);
  await act(async () => element.click());
  await settle();
};
const complete = (container: HTMLElement) =>
  container.querySelector<HTMLElement>('[data-attr="inspection.phone-complete"]');

test("each item coming back shows how it left", async () => {
  const container = await show();
  assert.ok(container.textContent?.includes("Scratch on the left"));
  assert.ok(container.querySelector('img[src="/files/out.webp"]'));
});

test("the bar counts what was found, and one tap saves it", async () => {
  const container = await show();
  await press(container.querySelectorAll<HTMLElement>('[data-inspection-condition="wear"]')[1]);
  const bar = container.querySelector("[data-phone-bar]")?.textContent ?? "";
  assert.match(bar, /1 item OK, 1 with wear/);
  await press(complete(container));
  assert.deepEqual(
    created[0]?.items.map((entry) => entry.overallCondition),
    ["good", "fair"],
  );
  assert.deepEqual(pushes, ["/dashboard/reservations/res_1"]);
});

test("a save that fails says so and keeps what was entered", async () => {
  refusal = new Error("down");
  mock.method(console, "error", () => {});
  const container = await show();
  await press(container.querySelectorAll<HTMLElement>('[data-inspection-condition="damage"]')[0]);
  await press(complete(container));
  assert.ok(toasts.includes(words.wizard.inspectionError));
  assert.deepEqual(pushes, []);
  assert.equal(
    container
      .querySelectorAll('[data-inspection-condition="damage"]')[0]
      ?.getAttribute("aria-checked"),
    "true",
  );
});
