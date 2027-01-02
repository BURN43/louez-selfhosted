import "@/lib/testing/install-dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";

import { PublicEnvProvider } from "@/components/shared/public-env-provider";
import { publicEnvSchema } from "@/lib/validators/validator.public-env";
import { StoreProvider } from "@/contexts/store-context";
import messages from "@/messages/en.json";

import { CheckoutDeposit } from "./checkout-deposit";

const render = (onlinePaymentEnabled: boolean) =>
  renderToStaticMarkup(
    <PublicEnvProvider
      config={publicEnvSchema.parse({
        NEXT_PUBLIC_APP_URL: "https://app.louez.test",
        NEXT_PUBLIC_APP_DOMAIN: "louez.test",
      })}
    >
      <NextIntlClientProvider locale="en" timeZone="Europe/Paris" messages={messages}>
        <StoreProvider
          storeId="store"
          currency="EUR"
          storeSlug="shop"
          storeName="Shop"
          onlinePaymentEnabled={onlinePaymentEnabled}
        >
          <CheckoutDeposit amount={100} reservationMode="request" />
        </StoreProvider>
      </NextIntlClientProvider>
    </PublicEnvProvider>,
  );

// A store that takes no card cannot hold a deposit on one.
test("only a store with online payment calls the deposit an authorization", () => {
  const { depositLabel, pricing } = messages.storefront.checkout;
  assert.ok(render(true).includes(depositLabel));
  assert.ok(!render(false).includes(depositLabel));
  assert.ok(render(false).includes(pricing.deposit));
});
