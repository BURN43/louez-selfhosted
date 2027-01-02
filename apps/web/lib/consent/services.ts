/**
 * Every service of the storefront that keeps something on the visitor's device
 * or hands data to someone else (docs/privacy/storefront.md). The banner, the
 * privacy page and what loads all read this list: a new service is one entry
 * here, its purpose in `storefront.consent.services`, and a `ConsentGate`
 * around what loads it. Visitors who chose before are then asked again.
 */

/** In the order the visitor reads them. `necessary` needs no consent. */
export const CONSENT_CATEGORIES = ["necessary", "statistics", "external", "marketing"] as const;
export type ConsentCategory = (typeof CONSENT_CATEGORIES)[number];
export type OptionalConsentCategory = Exclude<ConsentCategory, "necessary">;

/** What a store and its instance use, resolved on the server (`active-services.ts`). */
export interface ServiceUse {
  takesOnlinePayment: boolean;
  hasPartners: boolean;
  hasMap: boolean;
  hasProductVideo: boolean;
  postHog: boolean;
  openReplay: boolean;
  umami: boolean;
  fromHello: boolean;
}

export interface ConsentService {
  category: ConsentCategory;
  /** A brand; a service of our own has its name in the messages. */
  name: string | null;
  /** Who receives the data; null for the store itself. */
  provider: string | null;
  /** ISO code of the provider's country. */
  country: string | null;
  /** How long it stays on the device. */
  kept: "nothing" | "tab" | "untilDeleted" | { months: number };
  isActive: (use: ServiceUse) => boolean;
  /** What it leaves on our own domain, by the start of its name: removed with the consent. */
  storagePrefixes?: readonly string[];
  /** A script that cannot be unloaded: withdrawing its consent reloads the page. */
  isScript?: boolean;
}

export const VISIT_STORAGE_PREFIX = "louez_visit:";

export const CONSENT_SERVICES = {
  shop: {
    category: "necessary",
    name: null,
    provider: null,
    country: null,
    kept: "untilDeleted",
    isActive: () => true,
  },
  choice: {
    category: "necessary",
    name: null,
    provider: null,
    country: null,
    kept: { months: 12 },
    isActive: () => true,
  },
  // Only on the page where the customer pays (`storefront-privacy.test.ts`).
  stripe: {
    category: "necessary",
    name: "Stripe",
    provider: "Stripe Payments Europe, Ltd.",
    country: "IE",
    kept: { months: 12 },
    isActive: (use) => use.takesOnlinePayment,
  },
  // Set by the proxy on a partner's link only; open question in docs/privacy/storefront.md.
  partner: {
    category: "necessary",
    name: null,
    provider: null,
    country: null,
    kept: { months: 3 },
    isActive: (use) => use.hasPartners,
  },
  visits: {
    category: "statistics",
    name: null,
    provider: null,
    country: null,
    kept: "tab",
    isActive: () => true,
    storagePrefixes: [VISIT_STORAGE_PREFIX],
  },
  posthog: {
    category: "statistics",
    name: "PostHog",
    provider: "PostHog, Inc.",
    country: "US",
    kept: "nothing",
    isActive: (use) => use.postHog,
    storagePrefixes: ["ph_", "__ph_"],
    isScript: true,
  },
  openreplay: {
    category: "statistics",
    name: "OpenReplay",
    provider: null,
    country: null,
    kept: "tab",
    isActive: (use) => use.openReplay,
    storagePrefixes: ["__openreplay"],
    isScript: true,
  },
  umami: {
    category: "statistics",
    name: "Umami",
    provider: "Umami Software, Inc.",
    country: "US",
    kept: "nothing",
    isActive: (use) => use.umami,
    isScript: true,
  },
  openfreemap: {
    category: "external",
    name: "OpenFreeMap",
    provider: "Hyperknot Software Kft.",
    country: "HU",
    kept: "nothing",
    isActive: (use) => use.hasMap,
  },
  youtube: {
    category: "external",
    name: "YouTube",
    provider: "Google Ireland Limited",
    country: "IE",
    kept: "untilDeleted",
    isActive: (use) => use.hasProductVideo,
  },
  fromhello: {
    category: "marketing",
    name: "fromHello",
    provider: "fromHello",
    country: null,
    kept: "untilDeleted",
    isActive: (use) => use.fromHello,
    isScript: true,
  },
} as const satisfies Record<string, ConsentService>;

export type ConsentServiceId = keyof typeof CONSENT_SERVICES;

export const getConsentService = (id: ConsentServiceId): ConsentService => CONSENT_SERVICES[id];

export const isOptionalService = (id: ConsentServiceId): boolean =>
  CONSENT_SERVICES[id].category !== "necessary";

/** The services in use, in the order of the list. */
export const listActiveServices = (use: ServiceUse): ConsentServiceId[] =>
  (Object.keys(CONSENT_SERVICES) as ConsentServiceId[]).filter((id) =>
    getConsentService(id).isActive(use),
  );
