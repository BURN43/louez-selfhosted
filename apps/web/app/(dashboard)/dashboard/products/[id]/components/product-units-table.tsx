"use client";

import { useState } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Info, Printer } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

import {
  Badge,
  Button,
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Spinner,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  toastManager,
} from "@louez/ui";
import type { UnitAttributes } from "@louez/types";

import { UnitCheckBadges } from "@/components/dashboard/unit-check-badges";
import { useStoreTimezone } from "@/contexts/store-context";
import { formatWrittenDate } from "@/lib/utils/store-date";
import { useFormatLocale } from "@/hooks/use-format-locale";
import { invalidateProductInventory } from "@/lib/orpc/invalidation";
import { orpc } from "@/lib/orpc/react";

import { cn, toStoreDate, unitFieldsOf } from "@louez/utils";

import type { ProductInventoryUnit } from "../queries";
import { DowntimeDialog } from "./inventory/downtime-dialog";
import { EditUnitDetailsDialog } from "./inventory/edit-unit-details-dialog";
import { IndicatorsCell } from "./inventory/indicators-cell";
import { RetireDialog } from "./inventory/retire-dialog";
import { LIST_TABLE_FRAME } from "@/components/dashboard/shared/list-toolbar";

import { UnitHistorySheet } from "./inventory/unit-history-sheet";
import { UnitRowActions } from "./inventory/unit-row-actions";
import { formatUnitAttributes, getApiErrorMessage } from "./inventory/util.inventory-format";

interface ProductUnitsTableProps {
  units: ProductInventoryUnit[];
  readOnly?: boolean;
  /** The product's variants, to show each unit's values by their name. */
  variantAxes?: InventoryVariantAxis[];
}

/** A product's variant, as the stock card names it (« Pointure »). */
export interface InventoryVariantAxis {
  key: string;
  label: string;
}

/** A variant's tag: stone. The colours only told axes apart, a meaning the
 * order and the label already carry; colour is kept for status and choice. */
const AXIS_TAG_CLASS = "bg-muted text-foreground";

function isUnitAttributes(value: unknown): value is UnitAttributes {
  return typeof value === "object" && value !== null;
}

export const ProductUnitsTable = ({
  units,
  readOnly = false,
  variantAxes = [],
}: ProductUnitsTableProps) => {
  const { intl: formatLocale } = useFormatLocale();
  const timezone = useStoreTimezone();
  const t = useTranslations("dashboard.products.detail.inventory");
  const tInventory = useTranslations("dashboard.inventory");
  const tErrors = useTranslations("errors");
  const tAssets = useTranslations("assets");
  const tStock = useTranslations("assets.stock");
  const format = useFormatter();
  const router = useRouter();
  const queryClient = useQueryClient();
  const closeDowntimeMutation = useMutation(
    orpc.dashboard.products.closeDowntime.mutationOptions(),
  );
  const reinstateMutation = useMutation(orpc.dashboard.products.reinstateUnit.mutationOptions());

  const [pendingUnitId, setPendingUnitId] = useState<string | null>(null);
  const [selectedDowntimeUnit, setSelectedDowntimeUnit] = useState<ProductInventoryUnit | null>(
    null,
  );
  const [selectedRetireUnit, setSelectedRetireUnit] = useState<ProductInventoryUnit | null>(null);
  const [selectedEditUnit, setSelectedEditUnit] = useState<ProductInventoryUnit | null>(null);
  const [selectedHistoryUnit, setSelectedHistoryUnit] = useState<ProductInventoryUnit | null>(null);

  const handleCloseDowntime = async (unit: ProductInventoryUnit) => {
    if (readOnly || !unit.currentDowntime) {
      return;
    }

    setPendingUnitId(unit.id);
    try {
      await closeDowntimeMutation.mutateAsync({
        downtimeId: unit.currentDowntime.id,
      });

      toastManager.add({
        title: tInventory("toasts.downtimeClosed"),
        type: "success",
      });
      await invalidateProductInventory(queryClient);
      router.refresh();
    } catch (error) {
      toastManager.add({
        title: getApiErrorMessage(error, tErrors),
        type: "error",
      });
    } finally {
      setPendingUnitId(null);
    }
  };

  const handleReinstate = async (unit: ProductInventoryUnit) => {
    if (readOnly) return;
    setPendingUnitId(unit.id);
    try {
      await reinstateMutation.mutateAsync({ unitId: unit.id });

      toastManager.add({ title: tInventory("toasts.reinstated"), type: "success" });
      await invalidateProductInventory(queryClient);
      router.refresh();
    } catch (error) {
      toastManager.add({
        title: getApiErrorMessage(error, tErrors),
        type: "error",
      });
    } finally {
      setPendingUnitId(null);
    }
  };

  // The notes column (conflicts, notes) only when one unit has something.
  const showsIndicators = units.some((unit) => unit.hasConflicts || Boolean(unit.notes));

  // The units in service; those retired are folded under them.
  const activeUnits = units.filter((unit) => unit.lifecycleStatus !== "retired");
  const retiredUnits = units.filter((unit) => unit.lifecycleStatus === "retired");
  const fields = unitFieldsOf(units[0]?.assetType);
  const showsPlate = fields.includes("licensePlate");
  const showsHu = fields.includes("huUntil");
  // No variants on the product nor attributes on any unit: no empty column.
  const showsVariants =
    variantAxes.length > 0 ||
    units.some((unit) =>
      Boolean(formatUnitAttributes(isUnitAttributes(unit.attributes) ? unit.attributes : null)),
    );
  const now = new Date();
  const today = toStoreDate(now, timezone);
  // A downtime is « current » once it has started; one still to come is the
  // next: the unit is available until then.
  const hasStarted = (unit: ProductInventoryUnit) =>
    Boolean(unit.currentDowntime && new Date(unit.currentDowntime.startsAt) <= now);

  // The name is the whole line's link: a tap anywhere on it opens the unit.
  const renderIdentifier = (unit: ProductInventoryUnit) => (
    <div className="flex items-center gap-m">
      <Link
        href={`/dashboard/products/units/${unit.id}`}
        className="flex flex-col outline-none after:absolute after:inset-0 focus-visible:underline"
      >
        {unit.assetNumber ?? unit.identifier}
        {unit.assetNumber && unit.identifier !== unit.assetNumber ? (
          <span className="text-muted-foreground text-body-s font-regular">{unit.identifier}</span>
        ) : null}
      </Link>
      {pendingUnitId === unit.id ? <Spinner className="text-muted-foreground h-3.5 w-3.5" /> : null}
    </div>
  );

  const renderHu = (unit: ProductInventoryUnit) =>
    unit.huUntil
      ? format.dateTime(new Date(unit.huUntil), { dateStyle: "medium", timeZone: "UTC" })
      : null;

  // The product's variants by their name, as tags (not the stored key:
  // « shoe-size: 36 »).
  const renderVariants = (unit: ProductInventoryUnit) => {
    if (variantAxes.length > 0 && isUnitAttributes(unit.attributes)) {
      return (
        <span className="flex flex-wrap gap-xs">
          {variantAxes.map((axis) => {
            const value = (unit.attributes as Record<string, string>)[axis.key]?.trim();
            return value ? (
              <span
                key={axis.key}
                title={axis.label}
                className={cn(
                  "inline-flex h-6 items-center corner-s px-m text-body-s font-medium",
                  AXIS_TAG_CLASS,
                )}
              >
                <span className="sr-only">{axis.label} : </span>
                {value}
              </span>
            ) : null;
          })}
        </span>
      );
    }
    return formatUnitAttributes(isUnitAttributes(unit.attributes) ? unit.attributes : null) || null;
  };

  // One status: in service (available, out today, in downtime) or retired,
  // with why and until when; a downtime still to come is said beside it.
  const renderStatus = (unit: ProductInventoryUnit) => {
    if (unit.lifecycleStatus === "retired") {
      return (
        <span className="text-muted-foreground flex flex-wrap items-center gap-x-s gap-y-xs text-body-s">
          <Badge variant="expired">{t("retired")}</Badge>
          {unit.retirementReason ? tInventory(`retirementReasons.${unit.retirementReason}`) : null}
          {unit.retiredAt
            ? ` · ${formatWrittenDate(unit.retiredAt, timezone, "day", formatLocale)}`
            : ""}
        </span>
      );
    }

    const downtime = unit.currentDowntime;
    const inDowntime = hasStarted(unit);

    return (
      <span className="text-muted-foreground flex flex-wrap items-center gap-x-s gap-y-xs text-body-s">
        {inDowntime ? (
          <Badge variant="pending">{t("inDowntime")}</Badge>
        ) : unit.isBusyToday ? (
          <Badge variant="progress">{t("busyToday")}</Badge>
        ) : (
          <Badge variant="success">{t("available")}</Badge>
        )}
        {downtime && inDowntime ? (
          <span>
            {tInventory("downtimeReasons." + downtime.reason)}
            {" · "}
            {downtime.endsAt
              ? tInventory("downtime.until", {
                  date: formatWrittenDate(downtime.endsAt, timezone, "dateTime", formatLocale),
                })
              : tInventory("downtime.openEnded")}
          </span>
        ) : downtime ? (
          <span>
            {tInventory("downtime.next", {
              reason: tInventory("downtimeReasons." + downtime.reason),
            })}
            {" · "}
            {formatWrittenDate(downtime.startsAt, timezone, "dateTime", formatLocale)}
          </span>
        ) : null}
        {downtime?.note ? (
          <DowntimeNote note={downtime.note} label={tInventory("downtimeDialog.note")} />
        ) : null}
        <UnitCheckBadges unit={unit} today={today} />
      </span>
    );
  };

  // The way back, beside the menu: a unit in downtime goes back in service, a
  // retired one back into the fleet, in one click.
  const renderQuickAction = (unit: ProductInventoryUnit) => {
    if (readOnly) return null;
    if (unit.lifecycleStatus === "retired") {
      return (
        <Button
          variant="outline"
          size="xs"
          disabled={pendingUnitId === unit.id}
          onClick={() => void handleReinstate(unit)}
        >
          {tInventory("actions.reinstate")}
        </Button>
      );
    }
    if (hasStarted(unit)) {
      return (
        <Button
          variant="outline"
          size="xs"
          disabled={pendingUnitId === unit.id}
          onClick={() => void handleCloseDowntime(unit)}
        >
          {tInventory("actions.backInService")}
        </Button>
      );
    }
    return null;
  };

  const renderActions = (unit: ProductInventoryUnit, compact = false) => (
    <UnitRowActions
      compact={compact}
      row={unit}
      disabled={readOnly || pendingUnitId === unit.id}
      onCloseDowntime={handleCloseDowntime}
      onDeclareDowntime={setSelectedDowntimeUnit}
      onEditDetails={setSelectedEditUnit}
      onReinstate={handleReinstate}
      onRetire={setSelectedRetireUnit}
      onViewHistory={setSelectedHistoryUnit}
    />
  );

  const head = (label: string, className?: string) => (
    <TableHead className={cn("text-muted-foreground h-9 text-body-s font-medium", className)}>
      {label}
    </TableHead>
  );

  const renderUnits = (listed: ProductInventoryUnit[]) => (
    <>
      {/* Phone: one unit per line, its number, under it its plate, its place
          and its status, its menu on the right. */}
      <ul className="divide-y corner-l edge-s sm:hidden">
        {listed.map((unit) => (
          <li key={unit.id} className="relative flex items-start gap-m py-l ps-l pe-s">
            <div className="min-w-0 flex-1 space-y-s">
              <div className="flex items-center justify-between gap-m text-body-l font-medium tabular-nums">
                {renderIdentifier(unit)}
                {unit.hasConflicts || unit.notes ? (
                  <span className="relative z-1 -my-m">
                    <IndicatorsCell row={unit} />
                  </span>
                ) : null}
              </div>
              <dl className="text-muted-foreground flex flex-wrap gap-x-l gap-y-xs text-body-m empty:hidden">
                {[
                  showsPlate && unit.licensePlate
                    ? [tAssets("record.licensePlate"), unit.licensePlate]
                    : null,
                  showsHu && unit.huUntil ? [tStock("huUntil"), renderHu(unit)] : null,
                  unit.storageLocation ? [tAssets("storageLocation"), unit.storageLocation] : null,
                ]
                  .filter((entry) => entry !== null)
                  .map(([label, value]) => (
                    <div key={label} className="flex gap-xs">
                      <dt>{label}:</dt>
                      <dd className="text-foreground">{value}</dd>
                    </div>
                  ))}
              </dl>
              <div className="flex flex-wrap items-center gap-s text-body-m">
                {renderVariants(unit)}
                {renderStatus(unit)}
              </div>
              <div className="relative z-1 w-fit empty:hidden">{renderQuickAction(unit)}</div>
            </div>
            <div className="relative z-1 -mt-xs shrink-0">{renderActions(unit)}</div>
          </li>
        ))}
      </ul>

      <div className={cn(LIST_TABLE_FRAME, "max-sm:hidden")}>
        <Table>
          <TableHeader className="bg-muted">
            <TableRow className="hover:bg-transparent">
              {head(t("identifier"), "ps-xl")}
              {showsVariants ? head(t("attributes")) : null}
              {showsPlate ? head(tAssets("record.licensePlate")) : null}
              {showsHu ? head(tStock("huUntil")) : null}
              {head(tAssets("storageLocation"))}
              {head(t("unitStatus"))}
              {showsIndicators ? head(tInventory("table.notes"), "w-20 text-center") : null}
              <TableHead className="h-9 w-14 min-w-14"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {listed.map((unit) => (
              <TableRow key={unit.id} className="relative cursor-pointer last:edge-b-none">
                <TableCell className="h-14 py-s ps-xl font-medium tabular-nums">
                  {renderIdentifier(unit)}
                </TableCell>
                {showsVariants ? (
                  <TableCell className="text-muted-foreground">
                    {renderVariants(unit) ?? "–"}
                  </TableCell>
                ) : null}
                {showsPlate ? <TableCell>{unit.licensePlate || "–"}</TableCell> : null}
                {showsHu ? <TableCell>{renderHu(unit) ?? "–"}</TableCell> : null}
                <TableCell>{unit.storageLocation || "–"}</TableCell>
                <TableCell>{renderStatus(unit)}</TableCell>
                {showsIndicators ? (
                  <TableCell className="text-center">
                    <span className="relative z-1">
                      <IndicatorsCell row={unit} />
                    </span>
                  </TableCell>
                ) : null}
                <TableCell className="py-s pe-m">
                  <div className="relative z-1 flex items-center justify-end gap-s">
                    {renderQuickAction(unit)}
                    {renderActions(unit, true)}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  );

  return (
    <section className="space-y-m">
      <div className="flex flex-wrap items-center justify-between gap-m">
        <h3 className="text-body-l font-heavy">{tStock("devices")}</h3>
        {activeUnits.length > 0 && !readOnly ? (
          <Button
            variant="outline"
            className="max-sm:h-11"
            render={
              <Link
                href={`/dashboard/products/units/labels?ids=${activeUnits.map(({ id }) => id).join(",")}`}
              />
            }
          >
            <Printer className="size-4" />
            {tStock("printLabels")}
          </Button>
        ) : null}
      </div>
      {activeUnits.length > 0 ? (
        renderUnits(activeUnits)
      ) : (
        <p className="text-muted-foreground text-body-m">{t("noUnits")}</p>
      )}
      {retiredUnits.length > 0 ? (
        <Collapsible>
          <CollapsibleTrigger className="group text-muted-foreground hover:text-foreground flex min-h-11 items-center gap-s text-body-m">
            <ChevronRight className="size-4 transition-transform group-data-panel-open:rotate-90" />
            {tStock("retired", { count: retiredUnits.length })}
          </CollapsibleTrigger>
          <CollapsiblePanel>{renderUnits(retiredUnits)}</CollapsiblePanel>
        </Collapsible>
      ) : null}

      {!readOnly && (
        <>
          <DowntimeDialog
            open={selectedDowntimeUnit !== null}
            unit={selectedDowntimeUnit}
            onOpenChange={(open) => {
              if (!open) {
                setSelectedDowntimeUnit(null);
              }
            }}
          />
          <RetireDialog
            open={selectedRetireUnit !== null}
            unit={selectedRetireUnit}
            onOpenChange={(open) => {
              if (!open) {
                setSelectedRetireUnit(null);
              }
            }}
          />
          <EditUnitDetailsDialog
            open={selectedEditUnit !== null}
            unit={selectedEditUnit}
            onOpenChange={(open) => {
              if (!open) {
                setSelectedEditUnit(null);
              }
            }}
          />
          <UnitHistorySheet
            open={selectedHistoryUnit !== null}
            unit={selectedHistoryUnit}
            onOpenChange={(open) => {
              if (!open) {
                setSelectedHistoryUnit(null);
              }
            }}
          />
        </>
      )}
    </section>
  );
};

/**
 * A downtime's note, behind an ⓘ: read on hover, focus or a tap (a tooltip
 * never opens under a finger, so a popover).
 */
function DowntimeNote({ note, label }: { note: string; label: string }) {
  return (
    <Popover>
      <PopoverTrigger
        openOnHover
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            touch
            aria-label={label}
            className="text-muted-foreground hover:text-foreground relative z-1"
          />
        }
      >
        <Info className="size-3.5" />
      </PopoverTrigger>
      <PopoverContent className="max-w-xs whitespace-pre-line text-body-m" side="top">
        {note}
      </PopoverContent>
    </Popover>
  );
}
