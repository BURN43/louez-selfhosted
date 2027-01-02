"use client";

import { type ReactNode, useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { Price } from "@/components/storefront/ui/price";
import { StickyActionBar } from "@/components/storefront/ui/sticky-action-bar";

interface ProductBottomBarProps {
  /** The product's own button is out of sight above: the bar stands in for it. */
  isVisible: boolean;
  amount: number;
  /** Plain suffix under the amount ("pro Tag", "Forfait"); omitted for a computed total. */
  label?: string | null;
  /** Why the button is blocked; shown instead of dimming it. */
  blockedReason?: string | null;
  /** The one action, a full-size button. */
  children: ReactNode;
}

/**
 * Phone-only bar at the bottom edge: the price on the left, the one action
 * on the right. Hidden at `lg`, where the product's column stays on screen.
 * The page gets the bar's height back past the footer, so nothing ends up
 * behind it.
 */
export const ProductBottomBar = ({
  isVisible,
  amount,
  label,
  blockedReason,
  children,
}: ProductBottomBarProps) => {
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);

  useEffect(() => setPortalTarget(document.body), []);

  if (!portalTarget) return null;

  return createPortal(
    <>
      <div
        aria-hidden="true"
        className="h-[calc(--spacing(18)+env(safe-area-inset-bottom,0px))] shrink-0 bg-foreground lg:hidden"
      />
      {isVisible ? (
        <StickyActionBar desktop="hidden" placement="fixed">
          <div className="flex min-w-0 max-w-2/5 flex-col leading-tight">
            <Price amount={amount} size="lg" className="storefront-heading" />
            {blockedReason || label ? (
              <span className="truncate text-body-s text-muted-foreground">
                {blockedReason ?? label}
              </span>
            ) : null}
          </div>
          {children}
        </StickyActionBar>
      ) : null}
    </>,
    portalTarget,
  );
};
