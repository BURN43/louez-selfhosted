import { FromHelloTracker } from "@/components/fromhello-tracker";
import { UmamiAnalytics } from "@/components/umami-analytics";

/**
 * Every third-party marketing tracker of the instance, and nowhere else: the
 * root layout renders them where `clientTrackingFor` allows
 * (lib/util.client-tracking.ts), never in the storefront widget. In a store
 * each one waits for the visitor's consent (`StorefrontProviders`). A new
 * tracker or ad pixel goes to both, with its entry in lib/consent/services.ts
 * (docs/analytics/browser-trackers.md).
 */
export const MarketingTrackers = () => (
  <>
    <UmamiAnalytics />
    <FromHelloTracker />
  </>
);
