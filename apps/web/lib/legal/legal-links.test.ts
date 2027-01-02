import assert from "node:assert/strict";
import { test } from "node:test";

import { routeNativeLink } from "@/lib/native/link-routing";

import { legalLinks } from "./legal-links";

const APP = "https://app.louez.io";
const sourceUrl = "https://git.example.com/rental/louez";
const SOURCE = { id: "source", href: sourceUrl };

test("on Louez Cloud, the menus link louez.io's policy in the person's language, the terms, then the source", () => {
  assert.deepEqual(
    legalLinks({ standalone: false, billingEnabled: true, locale: "de", sourceUrl }),
    [
      { id: "privacy", href: "https://louez.io/de/legal/datenschutz" },
      { id: "terms", href: "/terms" },
      SOURCE,
    ],
  );
  assert.deepEqual(
    legalLinks({ standalone: false, billingEnabled: true, locale: "fr", sourceUrl })[0],
    {
      id: "privacy",
      href: "https://louez.io/fr/legal/politique-confidentialite",
    },
  );
});

test("a standalone instance links its own privacy page, and terms only where it bills", () => {
  assert.deepEqual(
    legalLinks({ standalone: true, billingEnabled: false, locale: "fr", sourceUrl }),
    [{ id: "privacy", href: "/privacy" }, SOURCE],
  );
  assert.deepEqual(
    legalLinks({ standalone: true, billingEnabled: true, locale: "fr", sourceUrl }),
    [{ id: "privacy", href: "/privacy" }, { id: "terms", href: "/terms" }, SOURCE],
  );
});

test("in the app, Louez Cloud's policy leaves the dashboard for the in-app browser", () => {
  const [privacy] = legalLinks({
    standalone: false,
    billingEnabled: true,
    locale: "en",
    sourceUrl,
  });
  assert.deepEqual(routeNativeLink({ href: privacy.href, origin: APP, download: null }), {
    kind: "external",
    url: "https://louez.io/en/legal/privacy-policy",
  });
});
