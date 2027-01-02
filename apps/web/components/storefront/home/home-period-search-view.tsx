"use client";

import { useTranslations } from "next-intl";

import type { RentalPeriodValue } from "@/components/storefront/date-picker/core/types";
import { RentalPeriodPicker } from "@/components/storefront/date-picker/rental-period-picker";
import type { RentalPeriodRules } from "@/lib/utils/util.rental-period";

interface HomePeriodSearchViewProps {
  rules: RentalPeriodRules;
  value: RentalPeriodValue | null;
  onChange: (period: RentalPeriodValue) => void;
}

/** The hero's one action, with cart persistence and routing supplied by its caller. */
export const HomePeriodSearchView = ({ rules, value, onChange }: HomePeriodSearchViewProps) => {
  const t = useTranslations("storefront.dateSelection");

  return (
    <div data-slot="home-period-search">
      <RentalPeriodPicker
        layout="button"
        value={value}
        onChange={onChange}
        applyLabel={t("showAvailable")}
        rules={rules}
        showTimezoneNotice
      />
    </div>
  );
};
