"use client";

import { useId, useState } from "react";

import { Gauge } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button, Input, Label } from "@louez/ui";
import { formatCurrency } from "@louez/utils";

import { useFormatLocale } from "@/hooks/use-format-locale";

import type { CustomItemValues } from "../../../new/utils/custom-item-form";
import { type BookedMileage, calculateExtraKm } from "../utils/extra-km";

interface ExtraKmCalculatorProps {
  mileage: BookedMileage;
  currency: string;
  onAdd: (item: CustomItemValues) => void;
}

/**
 * The kilometres past a booked package, from the readings at departure and
 * return: a proposal the store adds as a line, or not.
 */
export const ExtraKmCalculator = ({ mileage, currency, onAdd }: ExtraKmCalculatorProps) => {
  const t = useTranslations("dashboard.reservations.extraKm");
  const { intl: locale } = useFormatLocale();
  const id = useId();
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const result = calculateExtraKm(mileage, start, end);
  const price = formatCurrency(mileage.extraKmPrice, currency, locale);

  const reading = (key: "start" | "end", value: string, onChange: (value: string) => void) => (
    <div className="min-w-0 flex-1 space-y-s">
      <Label htmlFor={`${id}-${key}`}>{t(key)}</Label>
      <Input
        id={`${id}-${key}`}
        inputMode="numeric"
        autoComplete="off"
        className="tabular-nums"
        value={value}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, "").slice(0, 7))}
      />
    </div>
  );

  return (
    <div className="space-y-l corner-l edge-s p-l" data-slot="extra-km">
      <div>
        <p className="flex items-center gap-m text-body-m font-medium">
          <Gauge aria-hidden className="size-4" />
          {t("title")}
        </p>
        <p className="text-body-s text-muted-foreground">
          {t("terms", { km: mileage.includedKm, price })}
        </p>
      </div>
      <div className="flex gap-m">
        {reading("start", start, setStart)}
        {reading("end", end, setEnd)}
      </div>
      {result ? (
        <div className="flex flex-wrap items-center justify-between gap-m" role="status">
          <p className="text-body-m">
            {result.extraKm > 0
              ? t("result", {
                  driven: result.drivenKm,
                  extra: result.extraKm,
                  amount: formatCurrency(result.amount, currency, locale),
                })
              : t("none", { driven: result.drivenKm })}
          </p>
          {result.extraKm > 0 && result.amount > 0 ? (
            <Button
              variant="outline"
              className="min-h-11"
              onClick={() => {
                onAdd({
                  name: t("lineName", { extra: result.extraKm, price }),
                  description: t("lineDescription", { start, end, km: mileage.includedKm }),
                  quantity: 1,
                  unitPrice: result.amount,
                  deposit: 0,
                  pricingMode: "day",
                  pricingKind: "fixed",
                  basePeriodMinutes: 1440,
                });
                setStart("");
                setEnd("");
              }}
            >
              {t("add")}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};
