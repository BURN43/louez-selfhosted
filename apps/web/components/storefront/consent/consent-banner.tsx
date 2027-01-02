"use client";

import { useTranslations } from "next-intl";

import { Button } from "@louez/ui/components/button";
import { cn } from "@louez/utils";

import { StorefrontLink } from "@/components/storefront/ui/storefront-link";
import { useConsent } from "@/contexts/consent-context";
import { getConsentService } from "@/lib/consent/services";

import { ConsentSettings } from "./consent-settings";

const LINK_CLASS_NAME =
  "inline-flex min-h-11 items-center text-body-s text-muted-foreground underline underline-offset-4 hover:text-foreground";

/**
 * The last thing of every page, held at the bottom edge: at the page's end it
 * takes its own room, so it never hides the last lines. It stands above a
 * product's or the checkout's own bar, and under the cart. The page behind
 * stays usable; refusing costs the visitor nothing.
 */
export const ConsentBanner = ({ storeName }: { storeName: string }) => {
  const t = useTranslations("storefront.consent");
  const tFooter = useTranslations("storefront.footer");
  const { needsChoice, canChoose, services, choose, setSettingsOpen } = useConsent();
  if (!canChoose) return null;
  const hasMarketing = services.some((id) => getConsentService(id).category === "marketing");

  return (
    <>
      {needsChoice ? (
        <section
          aria-label={t("settings")}
          data-slot="consent-banner"
          className={cn(
            "sticky bottom-0 z-40 flex max-h-[60dvh] flex-col gap-m edge-t-s bg-background px-xl pt-l",
            "pb-[max(var(--space-s),env(safe-area-inset-bottom,0px))]",
            "max-lg:[body:has([data-slot=action-bar])_&]:bottom-[calc(env(safe-area-inset-bottom,0px)+--spacing(18))]",
            "sm:flex-row sm:flex-wrap sm:items-center sm:justify-center sm:gap-x-xl sm:px-xxl sm:pb-[max(var(--space-l),env(safe-area-inset-bottom,0px))]",
          )}
        >
          <p className="min-h-10 overflow-y-auto text-body-m sm:max-w-prose sm:flex-1 sm:basis-72">
            {t("text", { marketing: hasMarketing ? "yes" : "no" })}
          </p>
          <div className="grid shrink-0 grid-cols-2 gap-m **:data-[slot=button]:h-auto **:data-[slot=button]:min-h-11 **:data-[slot=button]:min-w-0 **:data-[slot=button]:px-m **:data-[slot=button]:text-body-m **:data-[slot=button]:whitespace-normal">
            <Button
              variant="outline"
              onClick={() => choose({ statistics: false, external: false, marketing: false })}
            >
              {t("necessaryOnly")}
            </Button>
            <Button
              variant="outline"
              onClick={() => choose({ statistics: true, external: true, marketing: true })}
            >
              {t("acceptAll")}
            </Button>
          </div>
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-l">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex min-h-11 cursor-pointer items-center text-body-m font-semibold underline underline-offset-4"
            >
              {t("choose")}
            </button>
            <span className="flex gap-x-l">
              <StorefrontLink href="/legal" className={LINK_CLASS_NAME}>
                {tFooter("legalNotice")}
              </StorefrontLink>
              <StorefrontLink href="/privacy" className={LINK_CLASS_NAME}>
                {tFooter("privacy")}
              </StorefrontLink>
            </span>
          </div>
        </section>
      ) : null}
      <ConsentSettings storeName={storeName} />
    </>
  );
};
