"use client";

import { useState } from "react";

import { MapPin, Printer } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";

import { Button, Checkbox, Label } from "@louez/ui";

import { LIST_TABLE_FRAME } from "@/components/dashboard/shared/list-toolbar";
import { UnitCheckBadges } from "@/components/dashboard/unit-check-badges";

import type { UnitListRow } from "./queries";

interface UnitListProps {
  units: UnitListRow[];
  today: string;
}

/** The units by number; those ticked get their labels printed together. */
export const UnitList = ({ units, today }: UnitListProps) => {
  const t = useTranslations("assets");
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  // A search can take a ticked unit off the page: only what shows is printed.
  const selected = units.filter(({ id }) => ticked.has(id));
  const allSelected = selected.length === units.length;

  const toggle = (id: string, checked: boolean) =>
    setTicked((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });

  return (
    <div className="space-y-m">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-m">
        <Label className="flex min-h-11 items-center gap-m ps-l font-regular">
          <Checkbox
            checked={allSelected}
            indeterminate={selected.length > 0 && !allSelected}
            onCheckedChange={(checked) =>
              setTicked(checked ? new Set(units.map(({ id }) => id)) : new Set())
            }
          />
          {t("selectAll", { count: units.length })}
        </Label>
        {selected.length > 0 ? (
          <Button
            className="max-sm:h-11"
            render={
              <Link
                href={`/dashboard/products/units/labels?ids=${selected.map(({ id }) => id).join(",")}`}
              />
            }
          >
            <Printer className="size-4" />
            {t("printLabels", { count: selected.length })}
          </Button>
        ) : null}
      </div>
      <ul className={`${LIST_TABLE_FRAME} divide-y`}>
        {units.map((unit) => (
          <li key={unit.id} className="flex items-stretch">
            <Label className="flex w-12 shrink-0 items-center justify-center">
              <Checkbox
                aria-label={t("selectUnit", { unit: unit.assetNumber ?? unit.identifier })}
                checked={ticked.has(unit.id)}
                onCheckedChange={(checked) => toggle(unit.id, checked)}
              />
            </Label>
            <Link
              href={`/dashboard/products/units/${unit.id}`}
              className="hover:bg-accent/50 focus-visible:bg-accent/50 flex min-w-0 flex-1 flex-col gap-xs py-l pe-l outline-none sm:flex-row sm:items-center sm:gap-l"
            >
              <span className="w-28 shrink-0 text-body-m font-medium tabular-nums">
                {unit.assetNumber}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-body-m">{unit.productName}</span>
                <span className="text-muted-foreground block truncate text-body-s">
                  {[
                    unit.identifier === unit.assetNumber ? null : unit.identifier,
                    unit.licensePlate,
                    unit.serialNumber,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              <span className="flex flex-wrap items-center gap-s empty:hidden">
                <UnitCheckBadges unit={unit} today={today} />
              </span>
              {unit.storageLocation ? (
                <span className="text-muted-foreground flex min-w-0 items-center gap-xs text-body-s sm:w-36 sm:shrink-0">
                  <MapPin aria-hidden className="size-4 shrink-0" />
                  <span className="truncate">{unit.storageLocation}</span>
                </span>
              ) : (
                <span className="max-sm:hidden sm:w-36 sm:shrink-0" />
              )}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
};
