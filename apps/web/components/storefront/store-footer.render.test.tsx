import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { mock, test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { NextIntlClientProvider } from "next-intl";

import { InstanceProvider } from "@/components/instance-provider";
import type { StorefrontChromeVariant } from "@/lib/utils/util.storefront-chrome";
import messages from "@/messages/de.json";

// tsx loads the shared UI package through CommonJS with the classic JSX runtime.
Object.assign(globalThis, { React });

// The source code offer of the AGPL-3.0 (section 13) left the footer for the legal notice
// page, which the footer links: that page must keep it, outside any condition.

let variant: StorefrontChromeVariant = "default";
mock.module("@/components/storefront/shell/use-chrome-variant", {
  namedExports: { useChromeVariant: () => variant },
});
mock.module("@/components/storefront/ui/storefront-link", {
  namedExports: {
    StorefrontLink: ({ href, children }: { href: string; children: React.ReactNode }) => (
      <a href={href}>{children}</a>
    ),
  },
});
mock.module("@/components/ui/language-switcher", {
  namedExports: { LanguageSwitcher: () => null },
});

const SOURCE_URL = "https://git.example.com/rental/louez";
const SOURCE_LINK =
  /<a href="https:\/\/git\.example\.com\/rental\/louez"[^>]*>Quellcode \(AGPL-3\.0\)<\/a>/;

const render = async (hideLouezBranding: boolean) => {
  const { StoreFooter } = await import("./store-footer");
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="de" timeZone="Europe/Berlin" messages={messages}>
      <InstanceProvider
        config={{
          standalone: true,
          emailConfigured: true,
          googleAuthConfigured: false,
          billingEnabled: false,
          sourceUrl: SOURCE_URL,
        }}
      >
        <StoreFooter storeName="Radverleih" hideLouezBranding={hideLouezBranding} />
      </InstanceProvider>
    </NextIntlClientProvider>,
  );
};

for (const chrome of ["default", "compact"] as const) {
  test(`${chrome} footer: white-label hides the credit, and the source code link is not here`, async () => {
    variant = chrome;
    const html = await render(true);
    assert.doesNotMatch(html, /Powered by/);
    assert.doesNotMatch(html, SOURCE_LINK);
  });

  test(`${chrome} footer: without white-label, the credit shows`, async () => {
    variant = chrome;
    const html = await render(false);
    assert.match(html, /Powered by/);
    assert.doesNotMatch(html, SOURCE_LINK);
  });
}

test("the legal notice page offers the source code and the footer links that page", async () => {
  const page = await readFile(
    new URL("../../app/(storefront)/[slug]/legal/page.tsx", import.meta.url),
    "utf8",
  );
  assert.match(page, /<SourceCodeLink /);
  const html = await render(true);
  assert.match(html, /href="\/legal"/);
  assert.match(html, /href="\/privacy"[^>]*>Datenschutz</);
});
