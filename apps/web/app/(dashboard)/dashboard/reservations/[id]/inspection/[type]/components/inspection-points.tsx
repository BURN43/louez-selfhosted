"use client";

import { useId } from "react";

import { useTranslations } from "next-intl";

import { cn, FUEL_POINT_ID, METER_POINT_ID, meterUnitNamed } from "@louez/utils";
import type { InspectionPoint } from "@louez/api/services/inspection-checklists";
import { Button, Checkbox, Input } from "@louez/ui";
import { CheckIcon, WarningIcon } from "@louez/ui/icons";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@louez/ui/components/input-group";

import { useFormatLocale } from "@/hooks/use-format-locale";
import { formatReading } from "@/lib/utils/util.reading";

import { isVehicleReading } from "../util.meter-point";

/** What was noted for a point: ticked, or a number or a text as typed. */
export type PointValue = boolean | string;

/** As typed; on a meter, "12.500" is twelve thousand five hundred. */
const toNumber = (text: string, isMeter: boolean) =>
  Number(
    isMeter && /^\d{1,3}([.,]\d{3})+$/.test(text)
      ? text.replace(/[.,]/g, "")
      : text.replace(",", "."),
  );

/** A point's value as the inspection stores it. */
export const toFieldValue = (point: InspectionPoint, value: PointValue | undefined) => {
  const number =
    point.fieldType === "number" && typeof value === "string" && value.trim() !== ""
      ? toNumber(value.trim(), meterUnitNamed(point.numberUnit) !== null)
      : Number.NaN;
  return {
    templateFieldId: point.id,
    ...(point.id === METER_POINT_ID || point.id === FUEL_POINT_ID ? { label: point.name } : {}),
    checkboxValue: point.fieldType === "checkbox" ? value === true : null,
    numberValue: Number.isNaN(number) ? null : number,
    textValue: point.fieldType === "text" && typeof value === "string" ? value.trim() : null,
    hasIssue: false,
  };
};

export const isPointFilled = (point: InspectionPoint, value: PointValue | undefined) => {
  const { checkboxValue, numberValue, textValue } = toFieldValue(point, value);
  return checkboxValue === true || numberValue !== null || Boolean(textValue);
};

interface InspectionPointsProps {
  points: InspectionPoint[];
  /** A vehicle's kilometres and fuel stand out: its return is settled from them. */
  isVehicle: boolean;
  /** Several at once: one reading says nothing of each. */
  needsUnits: boolean;
  values: Record<string, PointValue>;
  /** What the departure recorded, by point. */
  departure?: Record<string, PointValue>;
  /** What the unit's meter last showed, when nothing was read at pickup. */
  lastReading?: string | null;
  isClean: boolean;
  /** Shows what a required point still needs. */
  showMissing: boolean;
  onChange: (pointId: string, value: PointValue) => void;
  onCleanChange: (isClean: boolean) => void;
  /** Notes a point that is not in order as a defect of the item. */
  onDefect?: (point: InspectionPoint) => void;
  /** The points noted as a defect: "all in order" leaves them open. */
  defectPoints: string[];
  itemName: string;
  onAllInOrder: (pointIds: string[]) => void;
}

/** The checklist of one item, a line a point, and whether the item is clean. */
export const InspectionPoints = ({
  points,
  isVehicle,
  needsUnits,
  values,
  departure,
  lastReading,
  isClean,
  showMissing,
  onChange,
  onCleanChange,
  onDefect,
  defectPoints,
  itemName,
  onAllInOrder,
}: InspectionPointsProps) => {
  const t = useTranslations("dashboard.settings.inspection.points");
  const id = useId();
  const { intl } = useFormatLocale();

  const toTick = points.filter(
    (point) =>
      point.fieldType === "checkbox" &&
      values[point.id] !== true &&
      !defectPoints.includes(point.id),
  );

  return (
    <div className="mt-l">
      {toTick.length > 1 ? (
        <Button
          type="button"
          variant="outline"
          touch
          className="mb-l"
          onClick={() => onAllInOrder(toTick.map((point) => point.id))}
        >
          <CheckIcon data-slot="icon" />
          {t("allInOrder")}
          <span className="sr-only">: {itemName}</span>
        </Button>
      ) : null}
      {needsUnits ? <p className="mb-l text-body-m text-warning-ink">{t("assignUnits")}</p> : null}
      <ul className="divide-y divide-border edge-t-s">
        {points.map((point) => {
          const fieldId = `${id}-${point.id}`;
          const value = values[point.id];
          const left = departure?.[point.id];
          const isMeter = meterUnitNamed(point.numberUnit) !== null;
          const before = typeof left === "string" && left ? left : isMeter ? lastReading : null;
          const reading = toFieldValue(point, value).numberValue;
          const standsOut = isVehicle && isVehicleReading(point);
          const missing = showMissing && point.isRequired && !isPointFilled(point, value);
          const notes = (
            <>
              {typeof left === "string" && left ? (
                <span className="block text-body-s text-muted-foreground">
                  {t("atPickup", {
                    value:
                      point.fieldType === "number"
                        ? formatReading(left, point.numberUnit, intl)
                        : left,
                  })}
                </span>
              ) : null}
              {isMeter && typeof left !== "string" && lastReading ? (
                <span className="block text-body-s text-muted-foreground">
                  {t("lastReading", { value: formatReading(lastReading, point.numberUnit, intl) })}
                </span>
              ) : null}
              {isMeter && before && reading !== null && reading < Number(before) ? (
                <span role="alert" className="block text-body-s text-destructive">
                  {t("belowLast")}
                </span>
              ) : null}
              {standsOut && !missing && !isPointFilled(point, value) ? (
                <span className="block text-body-s font-regular text-warning-ink">
                  {t("readNow")}
                </span>
              ) : null}
              {missing ? (
                <span className="block text-body-s text-destructive">{t("required")}</span>
              ) : null}
            </>
          );
          return point.fieldType === "checkbox" ? (
            <CheckLine
              key={point.id}
              id={fieldId}
              checked={value === true}
              onChange={(checked) => onChange(point.id, checked)}
              action={
                onDefect && value !== true ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    touch
                    className="shrink-0 text-muted-foreground"
                    title={t("asDefect", { name: point.name })}
                    aria-label={t("asDefect", { name: point.name })}
                    onClick={() => onDefect(point)}
                  >
                    <WarningIcon />
                  </Button>
                ) : null
              }
            >
              {point.name}
              {notes}
            </CheckLine>
          ) : (
            <li
              key={point.id}
              className={cn(
                "flex min-h-14 flex-wrap items-center justify-between gap-x-l gap-y-s py-s",
                standsOut && "bg-muted px-l py-m font-medium",
              )}
            >
              <label
                htmlFor={fieldId}
                className={cn(
                  "min-w-0 flex-1 basis-32 break-words",
                  standsOut ? "text-body-l" : "text-body-m",
                )}
              >
                {point.name}
                {notes}
              </label>
              {point.fieldType === "number" ? (
                <InputGroup className="w-36">
                  <InputGroupInput
                    id={fieldId}
                    inputMode="decimal"
                    autoComplete="off"
                    aria-invalid={missing || undefined}
                    className="tabular-nums"
                    value={typeof value === "string" ? value : ""}
                    onChange={(event) =>
                      onChange(point.id, event.target.value.replace(/[^\d.,-]/g, "").slice(0, 12))
                    }
                  />
                  {point.numberUnit ? (
                    <InputGroupAddon align="inline-end">
                      <InputGroupText>{point.numberUnit}</InputGroupText>
                    </InputGroupAddon>
                  ) : null}
                </InputGroup>
              ) : (
                <Input
                  id={fieldId}
                  maxLength={500}
                  aria-invalid={missing || undefined}
                  className="w-full sm:w-72"
                  value={typeof value === "string" ? value : ""}
                  onChange={(event) => onChange(point.id, event.target.value)}
                />
              )}
            </li>
          );
        })}
        <CheckLine id={`${id}-clean`} checked={isClean} onChange={onCleanChange}>
          {t("clean")}
        </CheckLine>
      </ul>
    </div>
  );
};

const CheckLine = ({
  id,
  checked,
  onChange,
  action,
  children,
}: {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  action?: React.ReactNode;
  children: React.ReactNode;
}) => (
  <li className="flex items-center gap-l">
    <Checkbox id={id} checked={checked} onCheckedChange={(next) => onChange(next === true)} />
    {/* The whole line is the target. */}
    <label htmlFor={id} className="flex min-h-11 min-w-0 flex-1 items-center py-m text-body-m">
      <span className="min-w-0 break-words">{children}</span>
    </label>
    {action}
  </li>
);
