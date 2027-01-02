"use client";

import { useTranslations } from "next-intl";

import type { RentalPeriodValue } from "@/components/storefront/date-picker/core/types";
import { RentalPeriodPicker } from "@/components/storefront/date-picker/rental-period-picker";
import type { RentalPeriodRules } from "@/lib/utils/util.rental-period";

interface HomeSearchViewProps {
  rules: RentalPeriodRules;
  query: string;
  period: RentalPeriodValue | null;
  onQueryChange: (query: string) => void;
  onPeriodChange: (period: RentalPeriodValue) => void;
  onSubmit: () => void;
}

/** What and when, then one button. Everything is optional: an empty search lists all products. */
export const HomeSearchView = ({
  rules,
  query,
  period,
  onQueryChange,
  onPeriodChange,
  onSubmit,
}: HomeSearchViewProps) => {
  const t = useTranslations("storefront.home");

  return (
    <form
      role="search"
      data-slot="home-search"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
      className="grid gap-2 lg:grid-cols-[2fr_2fr_13.75rem] lg:items-start"
    >
      <label className="relative block text-foreground">
        <span className="pointer-events-none absolute start-3.5 top-2.5 text-body-s text-muted-foreground lg:start-4.5 lg:top-3">
          {t("searchLabel")}
        </span>
        <input
          type="search"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder={t("searchPlaceholder")}
          enterKeyHint="search"
          className="block h-15.5 w-full rounded-[6px] bg-background px-3.5 pt-6.5 pb-1.5 text-body-m font-semibold outline-none placeholder:font-regular placeholder:text-muted-foreground focus-visible:outline-3 focus-visible:outline-primary lg:h-17.5 lg:px-4.5 lg:pt-7.5 lg:pb-2"
        />
      </label>
      <RentalPeriodPicker
        layout="inline"
        value={period}
        onChange={onPeriodChange}
        rules={rules}
        showTimezoneNotice
        fieldsClassName="gap-2 divide-x-0 border-0 bg-transparent"
        fieldClassName="h-15.5 rounded-[6px] bg-background px-3.5 py-2 text-foreground hover:bg-background focus-visible:outline-3 focus-visible:outline-primary lg:h-17.5 lg:px-4.5"
      />
      <button
        type="submit"
        className="storefront-press h-14 rounded-[6px] bg-primary text-body-m font-heavy text-primary-foreground hover:bg-primary/90 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary lg:h-17.5"
      >
        {t("searchSubmit")}
      </button>
    </form>
  );
};
