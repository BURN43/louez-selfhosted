"use client";

import { PlusIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { isSupportedLocale, type StoreSocialLinks } from "@louez/types";
import { cn } from "@louez/utils";

import { SOCIAL_NETWORK_LABELS, SocialNetworkIcon } from "@/components/shared/social-network-icon";
import { ConsentSettingsButton } from "@/components/storefront/consent/consent-settings-button";
import { useChromeVariant } from "@/components/storefront/shell/use-chrome-variant";
import { STOREFRONT_CONTAINER_CLASS_NAME } from "@/components/storefront/ui/storefront-container.constants";
import { StorefrontLink } from "@/components/storefront/ui/storefront-link";
import { LanguageSwitcher } from "@/components/ui/language-switcher";
import { resolveLouezCreditHref, type LouezCreditTarget } from "@/lib/storefront/util.louez-credit";
import { SERVICES_HREF } from "@/lib/storefront/util.services";
import type { StoreNavigation } from "@/lib/utils/util.store-navigation";
import { resolveStoreSocialLinks } from "@/lib/utils/util.store-social-links";

interface StoreFooterProps {
  storeName: string;
  /** The categories, listed under "rent". */
  navigation?: StoreNavigation;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  /** Bookings are requests the store answers: the footer says so. */
  isRequest?: boolean;
  showAccount?: boolean;
  /** Public profiles, shown as icon links. */
  social?: StoreSocialLinks | null;
  /** Free text before the copyright line (SIRET, accreditation, affiliation). */
  footerNote?: string | null;
  /** Preview controls; production keeps its navigation and language selector. */
  linkPrefetch?: boolean;
  showLanguageSwitcher?: boolean;
  /**
   * Louez Cloud: the "Powered by" credit names the store's trade and links its
   * louez.io page. Null or absent (self-hosted, landing demos): the plain louez.io link.
   */
  louezCredit?: LouezCreditTarget | null;
  /**
   * Ultra white-label storefronts omit the "Powered by Louez" footer signature. The
   * source code offer (AGPL-3.0 section 13) is on the legal notice page, `/legal`.
   */
  hideLouezBranding?: boolean;
}

const LINK_CLASS_NAME =
  "inline-flex min-h-11 min-w-11 items-center text-body-m text-foreground/75 underline-offset-4 hover:text-foreground hover:underline";

const MAX_CATEGORIES = 7;

/** Rough width of the name in heavy Archivo, in em, so that it fills the page whatever its letters. */
const estimateWidthEm = (name: string): number =>
  Array.from(name).reduce((width, letter) => {
    if (/[ijlftr.,'’ -]/.test(letter)) return width + 0.3;
    if (/[mwMW]/.test(letter)) return width + 0.84;
    if (/[a-z\u00df-\u00ff]/.test(letter)) return width + 0.51;
    return width + (letter > "\u2e7f" ? 1 : 0.67);
  }, 0);

interface FooterColumnProps {
  title: string;
  links: { label: string; href: string }[];
  prefetch?: boolean;
}

/** A list of links: open on desktop, folded behind its title on phones. */
const FooterColumn = ({ title, links, prefetch }: FooterColumnProps) => {
  const list = (
    <ul className="flex flex-col items-start pb-m lg:pb-zero">
      {links.map(({ label, href }) => (
        <li key={href}>
          <StorefrontLink prefetch={prefetch} href={href} className={LINK_CLASS_NAME}>
            {label}
          </StorefrontLink>
        </li>
      ))}
    </ul>
  );

  return (
    <>
      <details data-slot="footer-fold" className="group border-b border-border lg:hidden">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between text-body-l font-semibold [&::-webkit-details-marker]:hidden">
          {title}
          <PlusIcon
            aria-hidden
            className="size-5 text-primary transition-transform duration-200 ease-lagon group-open:rotate-45 motion-reduce:transition-none"
          />
        </summary>
        {list}
      </details>
      <div className="hidden lg:block">
        <p className="mb-2 text-body-l font-semibold">{title}</p>
        {list}
      </div>
    </>
  );
};

/**
 * Black in any store theme: how renting works and how to reach the store, its
 * links, the legal pages always in sight, then its name across the whole page.
 * Checkout keeps the legal line only, so nothing competes with the form.
 */
export const StoreFooter = ({
  storeName,
  navigation,
  email,
  phone,
  address,
  isRequest = false,
  showAccount = true,
  social,
  footerNote,
  linkPrefetch,
  showLanguageSwitcher = true,
  louezCredit,
  hideLouezBranding = false,
}: StoreFooterProps) => {
  const t = useTranslations("storefront.footer");
  const tHome = useTranslations("storefront.home");
  const tServices = useTranslations("storefront.services");
  const isCompact = useChromeVariant() === "compact";
  const locale = useLocale();
  const socialLinks = resolveStoreSocialLinks(social);
  const note = footerNote?.trim();

  const contactLinks = [
    address && {
      label: address,
      href: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`,
    },
    phone && { label: phone, href: `tel:${phone}` },
    email && { label: email, href: `mailto:${email}` },
  ].filter((link) => !!link);

  return (
    <footer
      data-slot="store-footer"
      className="dark @container overflow-clip bg-background text-foreground"
    >
      {isCompact ? null : (
        <div
          className={cn(
            STOREFRONT_CONTAINER_CLASS_NAME,
            "pt-10 lg:grid lg:grid-cols-12 lg:gap-6 lg:pt-16",
          )}
        >
          <div className="pb-6 lg:col-span-6 lg:pb-zero">
            <p className="text-2xl leading-tight font-heavy tracking-[-0.015em]">{storeName}</p>
            {isRequest ? (
              <p className="mt-3 max-w-90 text-body-m text-foreground/75">{tHome("confirmText")}</p>
            ) : null}
            {contactLinks.length > 0 ? (
              <ul className="mt-3 flex flex-col items-start">
                {contactLinks.map(({ label, href }) => (
                  <li key={href}>
                    <a
                      href={href}
                      {...(href.startsWith("https")
                        ? { target: "_blank", rel: "noopener noreferrer" }
                        : {})}
                      className={cn(LINK_CLASS_NAME, "whitespace-pre-line text-foreground")}
                    >
                      {label}
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
            {socialLinks.length > 0 ? (
              <ul className="-ms-m mt-m flex flex-wrap items-center">
                {socialLinks.map(({ network, url }) => (
                  <li key={network}>
                    <a
                      href={url}
                      target="_blank"
                      rel="me noopener noreferrer"
                      aria-label={SOCIAL_NETWORK_LABELS[network]}
                      className="flex size-11 items-center justify-center hover:text-foreground"
                    >
                      <SocialNetworkIcon network={network} className="size-5" />
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          <nav
            aria-label={t("navigation")}
            className="border-t border-border lg:col-span-6 lg:grid lg:auto-cols-fr lg:grid-flow-col lg:gap-6 lg:border-0"
          >
            <FooterColumn
              title={tHome("rent")}
              prefetch={linkPrefetch}
              links={[
                ...(navigation?.all ?? []).slice(0, MAX_CATEGORIES),
                { label: tHome("allEquipment"), href: "/catalog" },
              ]}
            />
            {navigation?.services ? (
              <FooterColumn
                title={tServices("title")}
                prefetch={linkPrefetch}
                links={[
                  ...navigation.services.slice(0, MAX_CATEGORIES),
                  { label: tServices("all"), href: SERVICES_HREF },
                ]}
              />
            ) : null}
            <FooterColumn
              title={t("service")}
              prefetch={linkPrefetch}
              links={[
                { label: t("contact"), href: "/contact" },
                ...(showAccount ? [{ label: t("myReservations"), href: "/account" }] : []),
              ]}
            />
          </nav>
        </div>
      )}

      <div
        className={cn(
          STOREFRONT_CONTAINER_CLASS_NAME,
          "flex flex-wrap items-center gap-x-6 py-4 text-body-s text-foreground/75",
          !isCompact && "lg:pt-12",
        )}
      >
        <nav aria-label={t("legalInfo")} className="flex flex-wrap gap-x-6">
          <StorefrontLink prefetch={linkPrefetch} href="/terms" className={LINK_CLASS_NAME}>
            {t("cgv")}
          </StorefrontLink>
          <StorefrontLink prefetch={linkPrefetch} href="/legal" className={LINK_CLASS_NAME}>
            {t("legalNotice")}
          </StorefrontLink>
          <StorefrontLink prefetch={linkPrefetch} href="/privacy" className={LINK_CLASS_NAME}>
            {t("privacy")}
          </StorefrontLink>
          <ConsentSettingsButton className={cn(LINK_CLASS_NAME, "cursor-pointer")} />
        </nav>
        {showLanguageSwitcher ? (
          // Phones have it in the menu.
          <LanguageSwitcher variant="compact" className="hover:text-foreground max-lg:hidden" />
        ) : null}
        {!hideLouezBranding ? (
          <p>
            {t("poweredBy")}{" "}
            {louezCredit ? (
              // Followed, with the referrer (the storefront's origin, by the referrer policy) so
              // louez.io's analytics count the visits each storefront sends.
              <a
                href={resolveLouezCreditHref(
                  louezCredit,
                  isSupportedLocale(locale) ? locale : louezCredit.fallbackLocale,
                )}
                target="_blank"
                rel="noopener"
                className="font-medium text-foreground hover:underline"
              >
                {t(`louezCredit.${louezCredit.trade ?? "home"}`)}
              </a>
            ) : (
              <a
                href="https://louez.io"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-foreground hover:underline"
              >
                Louez.io
              </a>
            )}
          </p>
        ) : null}
        <p className="ms-auto">
          &copy; {new Date().getFullYear()} {storeName}
        </p>
        {note ? <p className="w-full whitespace-pre-line">{note}</p> : null}
      </div>

      {isCompact ? null : (
        <p
          aria-hidden
          data-slot="store-wordmark"
          className="pointer-events-none -mb-[0.16em] bg-linear-to-b from-primary to-primary/15 bg-clip-text text-center leading-[1.05] font-heavy tracking-[-0.045em] whitespace-nowrap text-transparent select-none"
          style={{
            fontSize: `min(calc(94cqw / ${Math.max(estimateWidthEm(storeName), 2).toFixed(2)}), 22rem)`,
          }}
        >
          {storeName}
        </p>
      )}
    </footer>
  );
};
