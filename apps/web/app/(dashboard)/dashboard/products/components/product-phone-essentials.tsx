"use client";

import { useState } from "react";

import { useTranslations } from "next-intl";

import { Input, Label } from "@louez/ui";
import { formatCurrency } from "@louez/utils";

import { PhoneSegments } from "@/components/dashboard/phone/phone-segments";
import { useFormatLocale } from "@/hooks/use-format-locale";

import type { ProductFormComponentApi, ProductFormValues } from "../types";
import { useDurationFormat } from "./use-duration-format";
import { toNumber, usePricingDraft } from "./use-pricing-draft";

const PRICE_LABEL = {
  hour: "pricePerHour",
  day: "pricePerDay",
  week: "pricePerWeek",
} as const;

/** « 1 Tag und 12 Stunden »: whole days, then hours, then minutes, without the empty ones. */
const durationParts = (minutes: number) =>
  [
    { count: Math.floor(minutes / 1440), unit: "day" as const },
    { count: Math.floor((minutes % 1440) / 60), unit: "hour" as const },
    { count: Math.round(minutes % 60), unit: "minute" as const },
  ].filter((part) => part.count > 0);

/** An amount in the language's own writing, kept in the form as « 40.00 » while it is typed. */
const PriceField = ({
  label,
  value,
  suffix,
  disabled,
  invalid,
  onChange,
}: {
  label: string;
  value: string;
  suffix: string;
  disabled: boolean;
  invalid?: boolean;
  onChange: (value: string) => void;
}) => {
  const { intl } = useFormatLocale();
  const [typed, setTyped] = useState<string | null>(null);
  const written = value.trim()
    ? new Intl.NumberFormat(intl, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
        useGrouping: false,
      }).format(toNumber(value))
    : "";
  return (
    <div className="relative">
      <Input
        inputMode="decimal"
        aria-label={label}
        aria-invalid={invalid || undefined}
        placeholder="0"
        disabled={disabled}
        value={typed ?? written}
        onChange={(event) => {
          const raw = event.target.value;
          if (!/^\d*[.,]?\d{0,2}$/.test(raw)) return;
          setTyped(raw);
          onChange(raw.replace(",", "."));
        }}
        onBlur={() => setTyped(null)}
        className="*:pe-xxl"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute end-4 top-1/2 -translate-y-1/2 text-body-l text-muted-foreground"
      >
        {suffix}
      </span>
    </div>
  );
};

interface ProductPhoneEssentialsProps {
  form: ProductFormComponentApi;
  watchedValues: ProductFormValues;
  currency: string;
  currencySymbol: string;
  disabled: boolean;
  /** A save was tried: a missing price is marked. */
  showValidationErrors: boolean;
}

/**
 * What an owner changes most, under the name on a phone: the base price, the
 * deposit and how a begun period is billed. The same form fields as the
 * pricing card, which keeps everything else (tiers, seasons, VAT).
 */
export const ProductPhoneEssentials = ({
  form,
  watchedValues,
  currency,
  currencySymbol,
  disabled,
  showValidationErrors,
}: ProductPhoneEssentialsProps) => {
  const t = useTranslations("dashboard.products.form");
  const { intl } = useFormatLocale();
  const { long } = useDurationFormat();
  const draft = usePricingDraft(form, watchedValues);
  const isFixed = watchedValues.pricingKind === "fixed";
  const { duration, unit, price } = draft.baseRate;
  const label = isFixed
    ? t("fixedPriceLabel")
    : duration === 1 && unit !== "minute"
      ? t(PRICE_LABEL[unit])
      : t("phone.priceFor", { duration: long(duration, unit) });
  const invalid =
    showValidationErrors && (isFixed ? !toNumber(watchedValues.price) : !draft.hasBaseRate);

  return (
    <div className="flex flex-col gap-xl md:hidden">
      <div className="grid grid-cols-2 items-end gap-m">
        <div className="flex min-w-0 flex-col gap-m">
          <Label render={<span />}>{label}</Label>
          <PriceField
            label={label}
            value={isFixed ? (watchedValues.price ?? "") : price}
            suffix={currencySymbol}
            disabled={disabled}
            invalid={invalid}
            onChange={(next) =>
              isFixed
                ? form.setFieldValue("price", next)
                : draft.setBaseRate({ ...draft.baseRate, price: next })
            }
          />
        </div>
        <div className="flex min-w-0 flex-col gap-m">
          <Label render={<span />}>{t("deposit")}</Label>
          <PriceField
            label={t("deposit")}
            value={String(watchedValues.deposit ?? "")}
            suffix={currencySymbol}
            disabled={disabled}
            onChange={(next) => form.setFieldValue("deposit", next)}
          />
        </div>
      </div>

      {!isFixed && draft.hasBaseRate ? (
        <div className="flex flex-col gap-m">
          <Label render={<span />}>
            {t(unit === "day" && duration === 1 ? "phone.begunDays" : "phone.begunPeriods")}
          </Label>
          <PhoneSegments
            label={t("calculationMode.label")}
            value={draft.isProrated ? "prorated" : "whole"}
            options={[
              { value: "prorated", label: t("calculationMode.prorated.label") },
              {
                value: "whole",
                label: t(unit === "day" && duration === 1 ? "phone.wholeDay" : "phone.wholePeriod"),
              },
            ]}
            onChange={(mode) => draft.setProrated(mode === "prorated")}
          />
          <p className="text-body-m text-muted-foreground tabular-nums">
            {t("phone.example", {
              duration: new Intl.ListFormat(intl, { type: "conjunction" }).format(
                durationParts(draft.exampleMinutes).map((part) => long(part.count, part.unit)),
              ),
              price: formatCurrency(draft.priceAt(draft.exampleMinutes), currency, intl),
            })}
          </p>
        </div>
      ) : null}
    </div>
  );
};
