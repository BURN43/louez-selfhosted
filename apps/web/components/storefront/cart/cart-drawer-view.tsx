"use client";
import type { ReactNode } from "react";
import { ArrowRightIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  Button,
  Drawer,
  DrawerFooter,
  DrawerHeader,
  DrawerPanel,
  DrawerPopup,
  DrawerTitle,
} from "@louez/ui";
import { StorefrontLink } from "@/components/storefront/ui/storefront-link";
import type { CartSummary } from "@/contexts/cart-context";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useCloseOnBack } from "@/hooks/use-close-on-back";
import { CartTotals } from "./cart-totals";

/** Why the checkout button is disabled, as a `storefront.cart` key. */
export type CartBlockedReasonKey =
  | "checkoutBlocked"
  | "checking"
  | "resolveError"
  | "deliveryConflict"
  | "deliveryUnavailable";

export interface CartDrawerViewProps {
  isOpen: boolean;
  setOpen: (open: boolean) => void;
  close: () => void;
  summary: CartSummary;
  isEmpty: boolean;
  blockedReasonKey: CartBlockedReasonKey | null;
  checkoutHref?: string;
  onCheckout?: () => void;
  checkoutDisabled?: boolean;
  autoFocus?: boolean;
  modal?: boolean;
  emptyState: ReactNode;
  children: ReactNode;
}

export const CartDrawerView = ({
  isOpen,
  setOpen,
  close,
  summary,
  isEmpty,
  blockedReasonKey,
  checkoutHref,
  onCheckout,
  checkoutDisabled = false,
  autoFocus = true,
  modal = true,
  emptyState,
  children,
}: CartDrawerViewProps) => {
  const t = useTranslations("storefront.cart");
  const isSidePanel = useMediaQuery("(min-width: 1024px)");
  // `modal` is off in a preview, which must not touch the page's history.
  useCloseOnBack(isOpen && modal, close);
  return (
    <Drawer
      modal={modal}
      open={isOpen}
      onOpenChange={setOpen}
      position={isSidePanel ? "right" : "bottom"}
    >
      <DrawerPopup
        initialFocus={autoFocus}
        finalFocus={autoFocus}
        showCloseButton
        variant="inset"
        className="max-lg:h-[calc(100dvh-3rem)] max-lg:max-h-[calc(100dvh-3rem)] lg:max-w-md"
      >
        <DrawerHeader>
          <DrawerTitle className="storefront-heading flex items-baseline gap-m text-body-xxl">
            {t("title")}
            {summary.count > 0 ? (
              <span className="text-body-m font-regular text-muted-foreground">
                {t("itemsPlural", { count: summary.count })}
              </span>
            ) : null}
          </DrawerTitle>
        </DrawerHeader>

        {isEmpty ? (
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain touch-pan-y p-xxl">
            <div className="my-auto w-full">{emptyState}</div>
          </div>
        ) : (
          <DrawerPanel>{children}</DrawerPanel>
        )}

        {isEmpty ? null : (
          <DrawerFooter variant="bare" className="flex-col gap-m sm:flex-col">
            <CartTotals summary={summary} />
            {blockedReasonKey ? (
              <div className="flex flex-col gap-xs">
                <Button
                  type="button"
                  size="xl"
                  className="h-14 w-full text-body-l disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100"
                  disabled
                >
                  {t("next")}
                </Button>
                <p className="text-center text-body-s text-muted-foreground">
                  {t(blockedReasonKey)}
                </p>
              </div>
            ) : (
              <Button
                size="xl"
                className="h-14 w-full text-body-l"
                type="button"
                disabled={checkoutDisabled}
                onClick={onCheckout}
                data-slot="cart-checkout"
                render={
                  checkoutHref && !checkoutDisabled ? (
                    <StorefrontLink href={checkoutHref} onClick={close} />
                  ) : undefined
                }
              >
                {t("next")}
                <ArrowRightIcon aria-hidden className="size-5" />
              </Button>
            )}
            <Button
              variant="ghost"
              size="xl"
              className="h-11 w-full underline underline-offset-4"
              onClick={close}
            >
              {t("continueShopping")}
            </Button>
          </DrawerFooter>
        )}
      </DrawerPopup>
    </Drawer>
  );
};
