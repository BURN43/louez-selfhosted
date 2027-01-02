"use client";

import { useTranslations } from "next-intl";

import { HelpTip } from "@/components/storefront/ui/help-tip";
import { Price } from "@/components/storefront/ui/price";
import { useStore } from "@/contexts/store-context";
import { useFormatMoney } from "@/hooks/use-format-money";

import type { ReservationMode } from "../checkout.types";

export const CheckoutDeposit = ({
  amount,
  reservationMode,
}: {
  amount: number;
  reservationMode: ReservationMode;
}) => {
  const t = useTranslations("storefront.checkout");
  const tCart = useTranslations("storefront.cart");
  const { onlinePaymentEnabled = true } = useStore();
  const formatMoney = useFormatMoney();
  // A card hold is only promised by a store that can take one.
  const label = onlinePaymentEnabled ? t("depositLabel") : t("pricing.deposit");
  const help = (() => {
    if (!onlinePaymentEnabled) return tCart("depositNote");
    if (reservationMode === "payment") return t("depositAuthorizationInfo");
    return t("depositInfo", { amount: formatMoney(amount) });
  })();

  return (
    <div className="flex items-center justify-between gap-l text-body-m">
      <span className="inline-flex items-center gap-xs text-muted-foreground">
        {label}
        <HelpTip demoTarget="checkout-deposit-help" label={label}>
          {help}
        </HelpTip>
      </span>
      <Price amount={amount} size="sm" className="shrink-0" />
    </div>
  );
};
