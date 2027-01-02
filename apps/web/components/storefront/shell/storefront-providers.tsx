import type { ReactNode } from "react";

import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";

import type { StoreSettings } from "@louez/types";
import { getDeliveryAvailability } from "@louez/utils";

import { FromHelloTracker } from "@/components/fromhello-tracker";
import { OpenReplayProvider } from "@/components/openreplay-provider";
import { PostHogProvider } from "@/components/posthog-provider";
import { PostHogBootstrap } from "@/components/shared/posthog-bootstrap";
import { ConsentGate } from "@/components/storefront/consent/consent-gate";
import { QuickAddProvider } from "@/components/storefront/product/quick-add-provider";
import { UmamiAnalytics } from "@/components/umami-analytics";
import { AdvisorProvider } from "@/contexts/advisor-context";
import { AnalyticsProvider } from "@/contexts/analytics-context";
import { CatalogNavigationProvider } from "@/contexts/catalog-navigation-context";
import { CartProvider } from "@/contexts/cart-context";
import { CatalogPeriodProvider } from "@/contexts/catalog-period-context";
import { ConsentProvider } from "@/contexts/consent-context";
import { StoreProvider } from "@/contexts/store-context";
import { StorefrontSearchProvider } from "@/contexts/storefront-search-context";
import type { ConsentServiceId } from "@/lib/consent/services";
import { getEffectiveReservationMode, isStripeChargeable } from "@/lib/reservation-mode";
import type { StorefrontStore } from "@/lib/storefront/get-store-by-slug";
import { getStorePeriodRules } from "@/lib/utils/util.store-period-rules";

export type StorefrontShellVariant = "store" | "marketplace" | "bare";

interface StorefrontProvidersProps {
  store: StorefrontStore;
  variant: StorefrontShellVariant;
  basePath: string;
  messages: AbstractIntlMessages;
  advisorEnabled: boolean;
  /** The services in use (`loadActiveServices`), for the visitor to allow. */
  consentServices: readonly ConsentServiceId[];
  children: ReactNode;
}

/**
 * The one provider tree of the storefront. `bare` (embed) keeps only the
 * store context and translations: no analytics, cart or advisor inside an
 * iframe, and no consent asked, so what needs it stays locked there. `marketplace` tags analytics and PostHog with the channel.
 */
export const StorefrontProviders = ({
  store,
  variant,
  basePath,
  messages,
  advisorEnabled,
  consentServices,
  children,
}: StorefrontProvidersProps) => {
  const settings: Partial<StoreSettings> = store.settings ?? {};
  const storeProvider = (content: ReactNode) => (
    <StoreProvider
      storeId={store.id}
      currency={settings.currency || "EUR"}
      country={settings.country}
      storeSlug={store.slug}
      storeName={store.name}
      timezone={settings.timezone}
      durationRounding={settings.durationRounding}
      // A marketplace booking bills its pickup day: its visitor sees the real dates priced.
      pickupDayUnbilled={variant === "marketplace" ? null : settings.pickupDayUnbilled}
      maxDiscountPercent={store.theme?.maxDiscountPercent}
      basePath={basePath}
      periodRules={getStorePeriodRules(settings)}
      deliveryAvailability={getDeliveryAvailability(settings.delivery, store)}
      onlinePaymentEnabled={
        getEffectiveReservationMode(store) === "payment" || isStripeChargeable(store)
      }
    >
      <CatalogNavigationProvider>{content}</CatalogNavigationProvider>
    </StoreProvider>
  );

  if (variant === "bare") {
    return (
      <NextIntlClientProvider messages={messages}>{storeProvider(children)}</NextIntlClientProvider>
    );
  }

  const channel = variant === "marketplace" ? "marketplace" : undefined;
  const shop = (
    <StorefrontSearchProvider>
      <CartProvider>
        <AnalyticsProvider storeSlug={store.slug} channel={channel}>
          <AdvisorProvider
            storeSlug={store.slug}
            enabled={advisorEnabled}
            displayName={store.aiAdvisorSettings?.displayName}
            welcomeMessage={store.aiAdvisorSettings?.welcomeMessage}
            launcherStyle={store.aiAdvisorSettings?.launcherStyle}
          >
            <CatalogPeriodProvider>
              <QuickAddProvider>{children}</QuickAddProvider>
            </CatalogPeriodProvider>
          </AdvisorProvider>
        </AnalyticsProvider>
      </CartProvider>
    </StorefrontSearchProvider>
  );

  return (
    <NextIntlClientProvider messages={messages}>
      <ConsentProvider
        storeId={store.id}
        mode={settings.cookieBanner ?? "auto"}
        services={consentServices}
      >
        {/* The instance's own trackers, each only once the visitor allowed it. */}
        <ConsentGate service="posthog">
          <PostHogBootstrap />
          <PostHogProvider channel={channel} />
        </ConsentGate>
        <ConsentGate service="openreplay">
          <OpenReplayProvider
            surface="storefront"
            store={{ id: store.id, name: store.name, slug: store.slug }}
          />
        </ConsentGate>
        <ConsentGate service="umami">
          <UmamiAnalytics />
        </ConsentGate>
        <ConsentGate service="fromhello">
          <FromHelloTracker />
        </ConsentGate>
        {storeProvider(shop)}
      </ConsentProvider>
    </NextIntlClientProvider>
  );
};
