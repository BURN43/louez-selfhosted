import { isEmbedRequest } from "@/lib/embed/util.embed-request";
import { loadsClientAnalytics } from "@/lib/handoffs/handoff-privacy";

/** What the root layout loads in the browser (docs/analytics/browser-trackers.md). */
export interface ClientTracking {
  /** The client log, sent to the app itself. */
  clientLog: boolean;
  /** PostHog, with the browser's errors. */
  productAnalytics: boolean;
  /** The third-party marketing trackers, all in components/marketing-trackers.tsx. */
  marketingTrackers: boolean;
}

/**
 * A handoff page's URL holds a secret: nothing may read it. A demo's visitor
 * (a landing demo, a demo store of lib/demo) is no business metric. A store's
 * visitor is asked first: there PostHog and the marketing trackers load with
 * their consent (`StorefrontProviders`), and never in the storefront widget,
 * which lives on the store's own website and asks for none. The Louez app
 * (lib/native) loads no marketing tracker: the stores ask it to declare every
 * third-party tracker, and its pages share their scripts with the app's
 * bridge. PostHog, the app's own product analytics, stays.
 */
export const clientTrackingFor = ({
  headers,
  isPublicDemo,
  inDemoStore,
  isNativeApp,
}: {
  headers: Pick<Headers, "get">;
  isPublicDemo: boolean;
  inDemoStore: boolean;
  isNativeApp: boolean;
}): ClientTracking => {
  const clientLog = !isPublicDemo && !inDemoStore && loadsClientAnalytics(headers);
  // The proxy names the store of a storefront page, and marks the widget on any path.
  const isStorefront = headers.get("x-store-slug") !== null || isEmbedRequest(headers);
  const productAnalytics = clientLog && !isStorefront;
  return { clientLog, productAnalytics, marketingTrackers: productAnalytics && !isNativeApp };
};
