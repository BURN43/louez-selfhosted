"use client";

import { type KeyboardEvent, type ReactNode, useId, useRef, useState } from "react";

import { usePathname } from "next/navigation";
import { ArrowLeftIcon, LockIcon, PhoneIcon, SearchIcon, XIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { cn } from "@louez/utils";

import { CartTrigger } from "@/components/storefront/cart/cart-trigger";
import { HeaderAccountButton } from "@/components/storefront/shell/header-account-button";
import { HeaderMenu } from "@/components/storefront/shell/header-menu";
import { HeaderSearchCapsule } from "@/components/storefront/shell/header-search-capsule";
import { HEADER_ICON_CLASS_NAME } from "@/components/storefront/shell/header.constants";
import { StoreLogo } from "@/components/storefront/shell/store-logo";
import { useChromeVariant } from "@/components/storefront/shell/use-chrome-variant";
import { STOREFRONT_CONTAINER_CLASS_NAME } from "@/components/storefront/ui/storefront-container.constants";
import { StorefrontLink } from "@/components/storefront/ui/storefront-link";
import { useWindowScrolled } from "@/hooks/use-window-scrolled";
import type { RentalPeriodRules } from "@/lib/utils/util.rental-period";
import type { StoreNavigation } from "@/lib/utils/util.store-navigation";

interface StoreHeaderProps {
  storeName: string;
  logoUrl?: string | null;
  /** The store's categories, as links: the first ones here, all of them in the phone menu. */
  navigation: StoreNavigation;
  /** Store phone behind a call button; null hides it. */
  phone?: string | null;
  /**
   * The store's own website, when the storefront is the booking module of a
   * larger site: shown as a "back to the website" link before the logo.
   */
  websiteUrl?: string | null;
  /** Initials of the signed-in customer, computed on the server. */
  customerInitials?: string | null;
  customerIdentity?: { firstName: string; lastName: string; email: string } | null;
  /** Store-relative home href; the marketplace keeps its channel param. */
  homeHref?: string;
  homePrefetch?: boolean;
  /** Sales-channel badge next to the logo (marketplace). */
  channelBadge?: ReactNode;
  /** Store rules the period picker validates against. */
  periodRules: RentalPeriodRules;
  showAccount?: boolean;
  /** Disable account prefetching in previews with no live customer routes. */
  accountPrefetch?: boolean;
  /** The checkout's "secure payment" line: off when the store only takes requests. */
  showSecurePayment?: boolean;
  /** Controlled alternatives for previews that have no live cart or router state. */
  searchControl?: ReactNode;
  cartControl?: ReactNode;
}

const NAV_LINK_CLASS_NAME =
  "inline-flex min-h-11 items-center whitespace-nowrap text-body-m font-medium underline-offset-[6px] hover:underline";

/** Categories in the row under `xl`; "all products" leads to the others. */
const NARROW_NAV_CATEGORIES = 2;

/**
 * Shared store navigation. Phones get the logo, the cart and the menu;
 * from `lg` the categories sit in the row and the search opens under it.
 */
export const StoreHeader = ({
  storeName,
  logoUrl,
  navigation,
  phone,
  websiteUrl,
  customerInitials,
  customerIdentity,
  homeHref = "/",
  homePrefetch,
  channelBadge,
  periodRules,
  showAccount = true,
  accountPrefetch,
  showSecurePayment = true,
  searchControl,
  cartControl,
}: StoreHeaderProps) => {
  const t = useTranslations("storefront");
  const variant = useChromeVariant();
  const pathname = usePathname();
  const scrolled = useWindowScrolled();
  const searchPanelId = useId();
  const searchButtonRef = useRef<HTMLButtonElement>(null);
  // Tied to the page it was opened on: a search that leads elsewhere closes it.
  const [searchOpenOn, setSearchOpenOn] = useState<string | null>(null);
  const isCheckout = variant === "compact";
  const isSearchOpen = !isCheckout && searchOpenOn === pathname;
  const hasAllProductsLink = navigation.isTruncated || navigation.all.length === 0;

  const closeSearch = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    setSearchOpenOn(null);
    searchButtonRef.current?.focus();
  };

  return (
    <header
      data-slot="store-header"
      data-variant={variant}
      className={cn(
        "sticky top-0 z-40 edge-b-s bg-background",
        scrolled || isSearchOpen ? "border-border" : "border-transparent",
      )}
    >
      <div
        className={cn(
          STOREFRONT_CONTAINER_CLASS_NAME,
          "flex h-15 items-center gap-l lg:h-21 lg:gap-9",
        )}
      >
        <div className="flex min-w-0 items-center gap-m">
          {websiteUrl ? (
            <a
              href={websiteUrl}
              rel="noopener noreferrer"
              aria-label={t("header.backToWebsite")}
              title={t("header.backToWebsite")}
              className={cn(HEADER_ICON_CLASS_NAME, "-ms-l hidden lg:flex")}
            >
              <ArrowLeftIcon aria-hidden className="size-5" />
            </a>
          ) : null}
          <StoreLogo
            storeName={storeName}
            logoUrl={logoUrl}
            href={homeHref}
            prefetch={homePrefetch}
          />
          {channelBadge ? <div className="hidden shrink-0 sm:block">{channelBadge}</div> : null}
        </div>

        {isCheckout ? null : (
          <nav
            aria-label={t("header.categories")}
            className="hidden min-w-0 flex-1 items-center gap-7 lg:flex"
          >
            {navigation.header.length > 0 ? (
              // One line: a name that does not fit wraps out of sight, never under the icons.
              <div className="flex h-11 min-w-0 flex-wrap gap-x-7 overflow-hidden">
                {navigation.header.map((item, index) => (
                  <StorefrontLink
                    key={item.id}
                    href={item.href}
                    className={cn(
                      NAV_LINK_CLASS_NAME,
                      index >= NARROW_NAV_CATEGORIES && "hidden xl:inline-flex",
                    )}
                  >
                    {item.label}
                  </StorefrontLink>
                ))}
              </div>
            ) : null}
            {hasAllProductsLink || navigation.header.length > NARROW_NAV_CATEGORIES ? (
              <StorefrontLink
                href="/catalog"
                className={cn(NAV_LINK_CLASS_NAME, "shrink-0", !hasAllProductsLink && "xl:hidden")}
              >
                {t("catalog.allProducts")}
              </StorefrontLink>
            ) : null}
            <StorefrontLink href="/contact" className={cn(NAV_LINK_CLASS_NAME, "shrink-0")}>
              {t("footer.contact")}
            </StorefrontLink>
          </nav>
        )}

        <div className="ms-auto -me-m flex shrink-0 items-center">
          {isCheckout && showSecurePayment ? (
            <p className="hidden items-center gap-s pe-l text-body-s text-muted-foreground sm:flex">
              <LockIcon aria-hidden className="size-4" />
              {t("header.secure")}
            </p>
          ) : null}
          {isCheckout ? null : (
            <button
              ref={searchButtonRef}
              type="button"
              aria-expanded={isSearchOpen}
              aria-controls={searchPanelId}
              aria-label={t("catalog.search")}
              onClick={() => setSearchOpenOn(isSearchOpen ? null : pathname)}
              className={cn(HEADER_ICON_CLASS_NAME, "hidden lg:flex")}
            >
              {isSearchOpen ? (
                <XIcon aria-hidden className="size-5.5" />
              ) : (
                <SearchIcon aria-hidden className="size-5.5" />
              )}
            </button>
          )}
          {phone && !isCheckout ? (
            <a
              href={`tel:${phone}`}
              aria-label={t("header.call")}
              className={cn(HEADER_ICON_CLASS_NAME, "hidden lg:flex")}
            >
              <PhoneIcon aria-hidden className="size-5.5" />
            </a>
          ) : null}
          {showAccount && !isCheckout ? (
            <div className="hidden lg:block">
              <HeaderAccountButton
                initials={customerInitials}
                customer={customerIdentity}
                prefetch={accountPrefetch}
              />
            </div>
          ) : null}
          {cartControl ?? <CartTrigger />}
          <HeaderMenu
            storeName={storeName}
            logoUrl={logoUrl}
            navigation={navigation}
            phone={phone}
            websiteUrl={websiteUrl}
            isSignedIn={Boolean(customerIdentity)}
            showAccount={showAccount}
          />
        </div>
      </div>

      <div id={searchPanelId} hidden={!isSearchOpen}>
        {isSearchOpen ? (
          // The capsule's own fields take the keyboard; Escape leaves them all.
          <div className="hidden edge-t-s lg:block" onKeyDown={closeSearch}>
            <div className={cn(STOREFRONT_CONTAINER_CLASS_NAME, "py-l")}>
              {searchControl ?? <HeaderSearchCapsule rules={periodRules} autoFocus />}
            </div>
          </div>
        ) : null}
      </div>
    </header>
  );
};
