import "@/lib/testing/install-dom";

import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import { NextIntlClientProvider } from "next-intl";

import { InstanceProvider } from "@/components/instance-provider";
import { InstanceBrandProvider } from "@/components/shared/instance-brand-provider";
import type { InstanceBrand } from "@/lib/instance-brand";
import { NativeAppProvider } from "@/components/native/native-app-provider";
import { BROWSER_CONTEXT, type NativeAppContext } from "@/lib/native/app-context";
import { mount } from "@/lib/testing/dom";
import messages from "@/messages/en.json";

import { OnboardingLogo } from "./onboarding-logo";

const IOS_APP: NativeAppContext = {
  isNativeApp: true,
  platform: "ios",
  appVersion: "1.0.0",
  protocolVersion: 1,
};

let unmount: (() => void) | null = null;
afterEach(() => {
  unmount?.();
  unmount = null;
});

const renderLogo = ({
  billingEnabled = true,
  nativeApp = BROWSER_CONTEXT,
  brand = null,
}: {
  billingEnabled?: boolean;
  nativeApp?: NativeAppContext;
  brand?: InstanceBrand | null;
} = {}) => {
  const view = mount(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="Europe/Paris">
      <InstanceProvider
        config={{
          standalone: false,
          emailConfigured: true,
          googleAuthConfigured: true,
          billingEnabled,
          sourceUrl: "https://git.example.com/rental/louez",
        }}
      >
        <NativeAppProvider value={nativeApp}>
          <InstanceBrandProvider brand={brand}>
            <OnboardingLogo />
          </InstanceBrandProvider>
        </NativeAppProvider>
      </InstanceProvider>
    </NextIntlClientProvider>,
  );
  unmount = view.unmount;
  return view.container;
};

test("the logo opens louez.io in the reader's language, in a new tab", () => {
  const link = renderLogo().querySelector("a");
  assert.equal(link?.getAttribute("href"), "https://louez.io/en");
  assert.equal(link?.getAttribute("target"), "_blank");
  assert.equal(link?.getAttribute("aria-label"), "Louez.io (opens in a new tab)");
});

test("the logo leads nowhere on a self-hosted instance", () => {
  const container = renderLogo({ billingEnabled: false });
  assert.equal(container.querySelector("a"), null);
  assert.ok(container.querySelector('[aria-label="Louez"]'));
});

test("the logo leads nowhere in the mobile app", () => {
  assert.equal(renderLogo({ nativeApp: IOS_APP }).querySelector("a"), null);
});

test("a self-hosted instance shows its own name and symbol", () => {
  const brand = {
    name: "Example Rentals",
    logoUrl: "/files/store/logo/logo.png",
    markUrl: "/files/store/logo/symbol.png",
  };
  const container = renderLogo({ billingEnabled: false, brand });
  assert.ok(container.querySelector('[aria-label="Example Rentals"]'));
  assert.equal(container.querySelector("img")?.getAttribute("src"), brand.markUrl);
  assert.equal(container.querySelector('[aria-label="Louez"]'), null);
});
