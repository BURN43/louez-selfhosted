"use client";

import { useTranslations } from "next-intl";

import {
  DescriptionDetails,
  DescriptionItem,
  DescriptionList,
  DescriptionTerm,
} from "@louez/ui/components/description-list";
import { cn } from "@louez/utils";

import { Price } from "@/components/storefront/ui/price";
import type { CartSummary } from "@/contexts/cart-context";

interface CartTotalsProps {
  summary: CartSummary;
  className?: string;
}

/**
 * Subtotal, advertised savings, deposit and the total that counts. The
 * deposit is a hold, so it sits outside the total.
 */
export const CartTotals = ({ summary, className }: CartTotalsProps) => {
  const t = useTranslations("storefront.cart");
  const { savings, originalSubtotal } = summary.displayableSavings;
  const showSavings = savings > 0;

  return (
    // `data-slot="cart-totals"` stays: the landing demos point at it.
    <DescriptionList
      className={cn("gap-zero [&>*]:py-3 [&>*:not(:last-child)]:edge-b-s", className)}
      data-slot="cart-totals"
    >
      {showSavings ? (
        <>
          <DescriptionItem>
            <DescriptionTerm>{t("rental")}</DescriptionTerm>
            <DescriptionDetails className="line-through">
              <Price amount={originalSubtotal} size="sm" />
            </DescriptionDetails>
          </DescriptionItem>
          <DescriptionItem>
            <DescriptionTerm className="text-success">{t("discount")}</DescriptionTerm>
            <DescriptionDetails className="text-success">
              −<Price amount={savings} size="sm" className="text-inherit" />
            </DescriptionDetails>
          </DescriptionItem>
        </>
      ) : (
        <DescriptionItem>
          <DescriptionTerm>{t("rental")}</DescriptionTerm>
          <DescriptionDetails>
            <Price amount={summary.subtotal} size="sm" />
          </DescriptionDetails>
        </DescriptionItem>
      )}
      {summary.deposit > 0 ? (
        <DescriptionItem>
          <DescriptionTerm>{t("depositRefunded")}</DescriptionTerm>
          <DescriptionDetails>
            <Price amount={summary.deposit} size="sm" />
          </DescriptionDetails>
        </DescriptionItem>
      ) : null}
      <DescriptionItem emphasis="total" className="edge-t-none">
        <DescriptionTerm className="text-body-l">{t("rentalTotal")}</DescriptionTerm>
        <DescriptionDetails>
          <Price amount={summary.total} size="lg" />
        </DescriptionDetails>
      </DescriptionItem>
    </DescriptionList>
  );
};
