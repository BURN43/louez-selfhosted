import "server-only";

import { cache } from "react";

import { and, eq, isNotNull, ne } from "drizzle-orm";

import { db, products } from "@louez/db";

import { env, getPublicEnv } from "@/env";
import { getNativeAppContext } from "@/lib/native/app-context.server";
import { hasActivePartners } from "@/lib/partners/has-active-partners";
import { isStripeChargeable } from "@/lib/reservation-mode";
import type { StorefrontStore } from "@/lib/storefront/get-store-by-slug";

import { type ConsentServiceId, listActiveServices } from "./services";

const hasProductVideo = async (storeId: string): Promise<boolean> => {
  const [row] = await db
    .select({ id: products.id })
    .from(products)
    .where(
      and(eq(products.storeId, storeId), isNotNull(products.videoUrl), ne(products.videoUrl, "")),
    )
    .limit(1);
  return Boolean(row);
};

/** What this store's pages use now; the layout and the privacy page share one read. */
export const loadActiveServices = cache(
  async (store: StorefrontStore): Promise<ConsentServiceId[]> => {
    const [hasPartners, hasVideo, { isNativeApp }] = await Promise.all([
      hasActivePartners(store.id),
      hasProductVideo(store.id),
      getNativeAppContext(),
    ]);
    const publicEnv = getPublicEnv();
    // A demo store's visitors are no store's customers: no tracker of the instance.
    const isTracked = !store.demoVertical;
    const hasMarketing = isTracked && !isNativeApp;

    return listActiveServices({
      takesOnlinePayment: isStripeChargeable(store),
      hasPartners,
      hasMap:
        (store.latitude !== null && store.longitude !== null) ||
        Boolean(store.settings?.delivery?.enabled),
      hasProductVideo: hasVideo,
      postHog: isTracked && Boolean(publicEnv.NEXT_PUBLIC_POSTHOG_KEY),
      openReplay: isTracked && Boolean(publicEnv.NEXT_PUBLIC_OPENREPLAY_STOREFRONT_PROJECT_KEY),
      umami:
        hasMarketing &&
        Boolean(env.NEXT_PUBLIC_UMAMI_SCRIPT_URL && env.NEXT_PUBLIC_UMAMI_WEBSITE_ID),
      fromHello:
        hasMarketing && Boolean(env.NEXT_PUBLIC_FROMHELLO_KEY && env.NEXT_PUBLIC_FROMHELLO_API_URL),
    });
  },
);
