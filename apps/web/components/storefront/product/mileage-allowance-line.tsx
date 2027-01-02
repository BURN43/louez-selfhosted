"use client";

import { useTranslations } from "next-intl";

import type { MileageAllowance } from "@louez/types";

import { useFormatPrice } from "@/hooks/use-format-price";

/** What a vehicle's rent includes each day, and the price of a kilometre past it. */
export const MileageAllowanceLine = ({
  allowance,
}: {
  allowance: MileageAllowance | null | undefined;
}) => {
  const t = useTranslations("assets.mileage");
  const formatPrice = useFormatPrice();
  if (!allowance) return null;
  return (
    <p className="text-body-s text-muted-foreground">
      {allowance.extraKmPrice
        ? t("perDayThenPrice", {
            km: allowance.kmPerDay,
            price: formatPrice(Number(allowance.extraKmPrice)),
          })
        : t("perDay", { km: allowance.kmPerDay })}
    </p>
  );
};
