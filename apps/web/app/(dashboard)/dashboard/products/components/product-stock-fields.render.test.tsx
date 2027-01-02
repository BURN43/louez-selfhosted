import "@/lib/testing/install-dom";
// Before the fields, which build the oRPC client with the `fetch` it finds.
import { rpcAnswer, setFetchHandler } from "@/lib/testing/fake-fetch";

import assert from "node:assert/strict";
import { afterEach, mock, test } from "node:test";
import { act, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";

import { PublicEnvProvider } from "@/components/shared/public-env-provider";
import { mount, settle } from "@/lib/testing/dom";
import { publicEnvSchema } from "@/lib/validators/validator.public-env";
import messages from "@/messages/en.json";

import type { ProductInventoryUnit } from "../[id]/queries";
import type { ProductFormComponentApi, ProductFormValues } from "../types";

// A product's stock in the form: the one question, the numbers, the devices.

Object.assign(globalThis, { NodeFilter: window.NodeFilter });
mock.module("next/navigation", {
  namedExports: { useRouter: () => ({ refresh: () => {}, push: () => {} }) },
});
mock.module("@/contexts/store-context", {
  namedExports: { useStoreTimezone: () => "Europe/Berlin" },
});
setFetchHandler(async () => rpcAnswer({ items: [] }));

const words = messages.assets.stock;

const device = (n: number, more: Partial<ProductInventoryUnit> = {}): ProductInventoryUnit => ({
  id: `unit-${n}`,
  identifier: `ANH-000${n}`,
  assetNumber: `ANH-000${n}`,
  attributes: {},
  lifecycleStatus: "active",
  retiredAt: null,
  retirementReason: null,
  notes: null,
  purchasePrice: null,
  purchasedAt: null,
  assetType: "trailer",
  licensePlate: null,
  vin: null,
  serialNumber: null,
  huUntil: null,
  inspectionUntil: null,
  meterReading: null,
  storageLocation: null,
  currentDowntime: null,
  isBusyToday: false,
  hasConflicts: false,
  ...more,
});

let unmount = () => {};
afterEach(() => unmount());

const render = async (initial: Partial<ProductFormValues>, inventory?: ProductInventoryUnit[]) => {
  const { ProductStockFields } = await import("./product-stock-fields");
  const state = { values: {} as ProductFormValues };
  const Harness = () => {
    const [values, setValues] = useState({
      stockKind: "returnable",
      trackUnits: false,
      quantity: "1",
      units: [],
      bookingAttributeAxes: [],
      assetType: null,
      ...initial,
    } as unknown as ProductFormValues);
    state.values = values;
    const form = {
      setFieldMeta: () => {},
      setFieldValue: (name: string, value: unknown) =>
        setValues((current) => ({ ...current, [name]: value })),
    } as unknown as ProductFormComponentApi;
    return (
      <ProductStockFields
        form={form}
        watchedValues={values}
        inventoryUnits={inventory}
        asksType={!initial.assetType}
      />
    );
  };
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  const view = mount(
    <PublicEnvProvider
      config={publicEnvSchema.parse({
        NEXT_PUBLIC_APP_URL: "https://app.louez.test",
        NEXT_PUBLIC_APP_DOMAIN: "louez.test",
      })}
    >
      <QueryClientProvider client={queryClient}>
        <NextIntlClientProvider locale="en" timeZone="Europe/Berlin" messages={messages}>
          <Harness />
        </NextIntlClientProvider>
      </QueryClientProvider>
    </PublicEnvProvider>,
  );
  unmount = view.unmount;
  await settle();
  return state;
};

const click = async (element: Element | null | undefined, what: string) => {
  assert.ok(element, what);
  act(() => (element as HTMLElement).click());
  await settle();
};
const step = (by: "−1" | "+1") =>
  click(document.querySelector(`button[aria-label="${words.question} ${by}"]`), `the ${by} button`);
const withText = (selector: string, text: string) =>
  [...document.querySelectorAll(selector)].find((element) => element.textContent?.includes(text));

test("numbers on: as many devices as counted, nothing to fill in, the type asked once", async () => {
  const state = await render({ quantity: "2" });
  assert.equal(withText("p", words.typeQuestion), undefined);

  await click(document.querySelector("#stock-numbers"), "the numbers switch");
  assert.equal(state.values.trackUnits, true);
  assert.deepEqual(
    state.values.units?.map((unit) => unit.identifier),
    ["", ""],
  );

  await click(withText("button", messages.assets.types.trailer), "the trailer choice");
  assert.equal(state.values.assetType, "trailer");
  assert.ok(withText("p", "ANH-0001"), "says how the numbers will look");

  await step("+1");
  assert.equal(state.values.units?.length, 3);
  // Nothing is saved yet: a lower count takes the last one back, no question.
  await step("−1");
  assert.equal(state.values.units?.length, 2);

  await click(document.querySelector("#stock-numbers"), "the numbers switch");
  assert.equal(state.values.trackUnits, false);
  assert.equal(state.values.quantity, "2");
});

test("a lower count asks which saved device is gone, and keeps them all until then", async () => {
  const units = [device(1), device(2)];
  const state = await render(
    {
      trackUnits: true,
      assetType: "trailer",
      units: units.map(({ id, identifier }) => ({ id, identifier })),
    },
    units,
  );
  await step("−1");
  assert.ok(document.body.textContent?.includes(words.removeTitle));
  assert.equal(state.values.units?.length, 2);
  assert.ok(withText("[role=dialog] button", "ANH-0002"));
});

test("a device retired on the page leaves the form, so the next save does not bring it up", async () => {
  const units = [device(1), device(2, { lifecycleStatus: "retired" })];
  const state = await render(
    {
      trackUnits: true,
      assetType: "trailer",
      units: units.map(({ id, identifier }) => ({ id, identifier })),
    },
    units,
  );
  assert.deepEqual(
    state.values.units?.map((unit) => unit.id),
    ["unit-1"],
  );
});
