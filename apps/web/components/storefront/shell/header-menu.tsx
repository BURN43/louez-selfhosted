"use client";

import { useState } from "react";

import {
  ArrowLeftIcon,
  ArrowRightIcon,
  MailIcon,
  MenuIcon,
  PhoneIcon,
  SearchIcon,
  UserIcon,
  XIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";

import { Sheet, SheetClose, SheetPopup, SheetTitle, SheetTrigger } from "@louez/ui";
import { cn } from "@louez/utils";

import { HEADER_ICON_CLASS_NAME } from "@/components/storefront/shell/header.constants";
import { StoreLogo } from "@/components/storefront/shell/store-logo";
import { StorefrontLink } from "@/components/storefront/ui/storefront-link";
import { LanguageSwitcher } from "@/components/ui/language-switcher";
import { useStorefrontSearch } from "@/contexts/storefront-search-context";
import { useCloseOnBack } from "@/hooks/use-close-on-back";
import { SERVICES_HREF } from "@/lib/storefront/util.services";
import type { StoreNavigation } from "@/lib/utils/util.store-navigation";

interface HeaderMenuProps {
  storeName: string;
  logoUrl?: string | null;
  navigation: StoreNavigation;
  phone?: string | null;
  websiteUrl?: string | null;
  isSignedIn: boolean;
  showAccount: boolean;
}

const MAIN_ROW_CLASS_NAME =
  "storefront-heading flex min-h-16 items-center justify-between gap-l edge-b-s py-m text-body-xl";
const SIDE_ROW_CLASS_NAME = "flex min-h-14 items-center gap-l edge-b-s text-body-l";

/**
 * The phone's navigation: one full-screen panel with the search, every
 * category, the account, the contact and the language. The dialog traps the
 * focus, closes on Escape and locks the page's scroll.
 */
export const HeaderMenu = ({
  storeName,
  logoUrl,
  navigation,
  phone,
  websiteUrl,
  isSignedIn,
  showAccount,
}: HeaderMenuProps) => {
  const t = useTranslations("storefront");
  const tCommon = useTranslations("common");
  const [isOpen, setIsOpen] = useState(false);
  const { draft, setDraft, submit } = useStorefrontSearch();
  const close = () => setIsOpen(false);
  useCloseOnBack(isOpen, close);

  return (
    <Sheet open={isOpen} onOpenChange={setIsOpen}>
      <SheetTrigger
        aria-label={t("header.menu")}
        className={cn(HEADER_ICON_CLASS_NAME, "lg:hidden")}
      >
        {/* Two strokes, as in the store's other icons. */}
        <MenuIcon aria-hidden className="size-6 [&_:nth-child(2)]:hidden" />
      </SheetTrigger>
      <SheetPopup
        side="left"
        showCloseButton={false}
        className="h-full w-full max-w-none border-e-0 bg-background lg:hidden"
      >
        <SheetTitle className="sr-only">{t("header.menu")}</SheetTitle>
        <div className="flex h-15 shrink-0 items-center justify-between gap-l px-xl">
          <StoreLogo storeName={storeName} logoUrl={logoUrl} onClick={close} />
          <SheetClose aria-label={tCommon("close")} className={cn(HEADER_ICON_CLASS_NAME, "-me-m")}>
            <XIcon aria-hidden className="size-6" />
          </SheetClose>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-xl pt-m pb-[calc(var(--space-xxl)+env(safe-area-inset-bottom,0px))]">
          <form
            role="search"
            onSubmit={(event) => {
              event.preventDefault();
              submit();
              close();
            }}
            className="flex h-13 items-center gap-l corner-s bg-muted px-l has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-ring"
          >
            <SearchIcon aria-hidden className="size-5 shrink-0 text-muted-foreground" />
            <input
              type="search"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              aria-label={t("catalog.search")}
              placeholder={t("catalog.searchPlaceholder")}
              enterKeyHint="search"
              className="h-full min-w-0 flex-1 bg-transparent text-body-m outline-none placeholder:text-muted-foreground"
            />
          </form>

          <nav aria-label={t("header.categories")} className="mt-l flex flex-col">
            {[
              ...navigation.all,
              { id: "all", label: t("catalog.allProducts"), href: "/catalog" },
              ...(navigation.services
                ? [{ id: "services", label: t("services.title"), href: SERVICES_HREF }]
                : []),
            ].map((item) => (
              <StorefrontLink
                key={item.id}
                href={item.href}
                onClick={close}
                className={MAIN_ROW_CLASS_NAME}
              >
                <span className="min-w-0 break-words">{item.label}</span>
                <ArrowRightIcon aria-hidden className="size-5.5 shrink-0" />
              </StorefrontLink>
            ))}
          </nav>

          <nav aria-label={t("header.menu")} className="mt-l flex flex-col">
            {showAccount ? (
              <StorefrontLink
                href={isSignedIn ? "/account" : "/account/login"}
                onClick={close}
                className={SIDE_ROW_CLASS_NAME}
              >
                <UserIcon aria-hidden className="size-5.5" />
                {isSignedIn ? t("header.myAccount") : t("header.signIn")}
              </StorefrontLink>
            ) : null}
            <StorefrontLink href="/contact" onClick={close} className={SIDE_ROW_CLASS_NAME}>
              <MailIcon aria-hidden className="size-5.5" />
              {t("footer.contact")}
            </StorefrontLink>
            {phone ? (
              <a href={`tel:${phone}`} className={SIDE_ROW_CLASS_NAME}>
                <PhoneIcon aria-hidden className="size-5.5" />
                {phone}
              </a>
            ) : null}
            {websiteUrl ? (
              <a href={websiteUrl} rel="noopener noreferrer" className={SIDE_ROW_CLASS_NAME}>
                <ArrowLeftIcon aria-hidden className="size-5.5" />
                {t("header.backToWebsite")}
              </a>
            ) : null}
          </nav>
          <LanguageSwitcher className="-ms-s mt-l min-h-12 text-body-l" />
        </div>
      </SheetPopup>
    </Sheet>
  );
};
