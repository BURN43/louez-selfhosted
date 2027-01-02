import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

// The shop shows no consent banner because nothing in it needs consent
// (docs/privacy/storefront.md). Whoever adds a file here first has to say so in
// the privacy text, `app/(storefront)/[slug]/privacy`.

const WEB = fileURLToPath(new URL("../../", import.meta.url));
const SHOP = ["app/(storefront)", "components/storefront", "contexts", "lib/storefront"];

const sources = SHOP.flatMap((folder) =>
  readdirSync(join(WEB, folder), { recursive: true, encoding: "utf8" })
    .filter((name) => /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name))
    .map((name) => {
      const path = join(WEB, folder, name);
      const code = readFileSync(path, "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
      return { path: relative(WEB, path).replaceAll("\\", "/"), code };
    }),
);
const using = (pattern: RegExp) =>
  sources
    .filter(({ code }) => pattern.test(code))
    .map(({ path }) => path)
    .sort();

test("only what the customer asked for is kept on the device", () => {
  assert.deepEqual(using(/\b(?:localStorage|sessionStorage|indexedDB|document\.cookie)\b/), [
    // The demo shops' own guide.
    "components/storefront/shell/demo-storefront-guide.tsx",
    // The conversation with the advisor, once the customer writes to it.
    "contexts/advisor-context.tsx",
    "contexts/cart-context.tsx",
    // The catalogue's filters, for the way back to it.
    "contexts/catalog-navigation-context.tsx",
    // The booking being paid for, until its confirmation page.
    "lib/storefront/util.pending-checkout-storage.ts",
  ]);
});

test("a map is only reached through the tap that asks for it", () => {
  const library = /@vis\.gl\/react-maplibre|maplibre\/map-config/;
  assert.deepEqual(using(library), [
    "app/(storefront)/[slug]/checkout/components/checkout-fulfillment-map.tsx",
    "components/storefront/store-map.tsx",
  ]);
  assert.deepEqual(using(/<CheckoutFulfillmentMap\b|storefront\/store-map"|<StoreMapLazy\b/), [
    "app/(storefront)/[slug]/checkout/components/checkout-fulfillment-map-panel.tsx",
    "components/storefront/home/store-map-panel.tsx",
    "components/storefront/store-map-lazy.tsx",
  ]);
  for (const path of using(/<CheckoutFulfillmentMap\b|<StoreMapLazy\b/)) {
    const code = sources.find((source) => source.path === path)?.code ?? "";
    assert.match(code, /<MapPlaceholder\b|<MapOnTap\b/, path);
  }
});

test("no page embeds another site, or loads a picture or a script from one", () => {
  assert.deepEqual(using(/<(?:iframe|video|audio|embed)\b|preconnect|dns-prefetch/), []);
  assert.deepEqual(using(/\bsrc=(?:"|\{["`])(?:https?:)?\/\//), []);
  // Stripe's form, on the page of a deposit the customer came to pay.
  assert.deepEqual(using(/loadStripe\(/), [
    "app/(storefront)/[slug]/authorize-deposit/[reservationId]/deposit-form.tsx",
  ]);
});
