import assert from "node:assert/strict";
import { test } from "node:test";

import messages from "@/messages/de.json";

import {
  type ConsentServiceId,
  getConsentService,
  isOptionalService,
  listActiveServices,
  type ServiceUse,
} from "./services";

const NOTHING: ServiceUse = {
  takesOnlinePayment: false,
  hasPartners: false,
  hasMap: false,
  hasProductVideo: false,
  postHog: false,
  openReplay: false,
  umami: false,
  fromHello: false,
};
const EVERYTHING = Object.fromEntries(
  Object.keys(NOTHING).map((key) => [key, true]),
) as unknown as ServiceUse;

test("a store lists only what it uses; Stripe appears with its payments and needs no consent", () => {
  assert.deepEqual(listActiveServices(NOTHING), ["shop", "choice", "visits"]);
  const paid = listActiveServices({ ...NOTHING, takesOnlinePayment: true });
  assert.ok(paid.includes("stripe"));
  assert.equal(isOptionalService("stripe"), false);
});

test("every service has its words", () => {
  const words: Record<string, { name?: string; purpose: string }> =
    messages.storefront.consent.services;
  const all: ConsentServiceId[] = listActiveServices(EVERYTHING);
  assert.deepEqual(Object.keys(words).sort(), [...all].sort());
  for (const id of all) assert.ok(getConsentService(id).name ?? words[id]?.name, id);
});
