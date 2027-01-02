"use client";

import { useFormatMoney } from "@/hooks/use-format-money";

/** Money as the storefront writes it: "40 €", with cents as soon as there are any. */
export const useFormatPrice = () => {
  const formatMoney = useFormatMoney();

  return (amount: number, currency?: string): string =>
    formatMoney(amount, { currency, fractionDigits: Number.isInteger(amount) ? 0 : undefined });
};
