"use client";

import { type ReactNode, useEffect, useRef, useState, type SyntheticEvent } from "react";

import { ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";

import type { StockKindChangeBlocker } from "@louez/db";
import { ASSET_TYPES } from "@louez/types";
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogIcon,
  AlertDialogTitle,
  Button,
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
  InputQuantity,
  Switch,
} from "@louez/ui";
import { TriangleAlertIcon } from "@louez/ui/icons";
import { cn, formatAssetNumber } from "@louez/utils";
import { PRODUCT_LIST_LIMITS, type ProductUnitInput } from "@louez/validations";

import { UnitVariantsEditor } from "@/components/dashboard/unit-variants-editor";

import { RemoveUnitDialog } from "../[id]/components/inventory/remove-unit-dialog";
import { ProductUnitsTable } from "../[id]/components/product-units-table";
import type { ProductInventoryUnit } from "../[id]/queries";
import type {
  BookingAttributeAxisData,
  ProductFormComponentApi,
  ProductFormValues,
} from "../types";
import {
  getStockOption,
  getStockOptionFields,
  getStockOptionImpact,
  type StockOption,
} from "../utils/util.product-kind-choices";
import { resizeUnits, withLiveUnits } from "../utils/util.product-stock-units";

type QuantityFieldMeta = { errorMap?: Record<string, unknown> };

const NO_UNITS: ProductInventoryUnit[] = [];

/** One question answered by yes or no: its words on the left, the switch on the right. */
const SwitchLine = ({
  id,
  label,
  help,
  checked,
  disabled,
  onChange,
  strong = false,
}: {
  id: string;
  label: string;
  help: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
  strong?: boolean;
}) => (
  <div className="flex items-start justify-between gap-xl">
    <label htmlFor={id} className="min-w-0 cursor-pointer">
      <span className={cn("block text-body-l", strong && "font-heavy")}>{label}</span>
      <span id={`${id}-help`} className="text-muted-foreground block text-body-m text-pretty">
        {help}
      </span>
    </label>
    <Switch
      id={id}
      checked={checked}
      disabled={disabled}
      onCheckedChange={onChange}
      aria-describedby={`${id}-help`}
      className="mt-xxs"
    />
  </div>
);

/** What few products need, behind one line. */
export const StockFold = ({
  title,
  open,
  onOpenChange,
  children,
}: {
  title: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}) => (
  <Collapsible open={open} onOpenChange={onOpenChange} className="edge-t-s border-border">
    <CollapsibleTrigger className="group flex min-h-14 w-full items-center justify-between gap-m text-start text-body-l font-medium">
      {title}
      <ChevronRight className="text-muted-foreground size-5 transition-transform group-data-panel-open:rotate-90" />
    </CollapsibleTrigger>
    <CollapsiblePanel>
      <div className="pt-s pb-xl">{children}</div>
    </CollapsiblePanel>
  </Collapsible>
);

interface ProductStockFieldsProps {
  form: ProductFormComponentApi;
  watchedValues: ProductFormValues;
  /** The product's units as the store has them now, retired ones too. */
  inventoryUnits?: ProductInventoryUnit[];
  /** The variants the saved product has. */
  savedAxes?: BookingAttributeAxisData[];
  /** Before the product has a type, it is asked for with the numbers. */
  asksType: boolean;
  stockKindChangeBlockers?: StockKindChangeBlocker[];
  disabled?: boolean;
  showValidationErrors?: boolean;
  /** The member may delete catalogue variants and their values. */
  canDelete?: boolean;
}

/**
 * A product's stock, the same on a new product and on a saved one: how many
 * there are, whether each has its own number, the devices, and everything
 * else folded. New devices have no name to fill in; they get their number when
 * the product is saved. A saved device never goes with the count: lowering it
 * asks which one, and retires it, so its bookings stay.
 */
export const ProductStockFields = ({
  form,
  watchedValues,
  inventoryUnits = NO_UNITS,
  savedAxes = [],
  asksType,
  stockKindChangeBlockers = [],
  disabled = false,
  showValidationErrors = false,
  canDelete = false,
}: ProductStockFieldsProps) => {
  const t = useTranslations("assets.stock");
  const tAssets = useTranslations("assets");
  const tForm = useTranslations("dashboard.products.form");
  const tCommon = useTranslations("common");

  const option = getStockOption(watchedValues);
  const numbered = option === "units";
  const units = watchedValues.units ?? [];
  const axes = watchedValues.bookingAttributeAxes ?? [];
  const savedUnits = units.filter((unit) => unit.id);
  const newCount = units.length - savedUnits.length;
  const declared = Math.max(1, parseInt(watchedValues.quantity || "1", 10) || 1);
  const assetType = watchedValues.assetType ?? null;
  const exampleNumber = formatAssetNumber(assetType, 1);

  // A count typed under the saved devices waits until the field is left: « 1 »
  // may be the start of « 12 ».
  const [typedCount, setTypedCount] = useState<number | null>(null);
  const typing = useRef(false);
  const [removing, setRemoving] = useState(false);
  // The − button steps while it is held down. A dialog opened right then takes
  // the release for a click outside and closes, so it waits for the release.
  const pressing = useRef(false);
  const removesOnRelease = useRef(false);
  const followPress = () => {
    pressing.current = true;
    const release = () => {
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
      pressing.current = false;
      setTimeout(() => {
        if (removesOnRelease.current) setRemoving(true);
        removesOnRelease.current = false;
      });
    };
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
  };
  const [confirmsOff, setConfirmsOff] = useState<StockOption | null>(null);
  const [wantsVariants, setWantsVariants] = useState(false);
  const showsVariants = numbered && (axes.length > 0 || wantsVariants);
  const [moreOpen, setMoreOpen] = useState(
    axes.length > 0 || option === "consumable" || option === "untracked",
  );
  const missesVariant =
    showValidationErrors &&
    units.some((unit) => axes.some((axis) => !unit.attributes?.[axis.key]?.trim()));
  useEffect(() => {
    if (missesVariant) setMoreOpen(true);
  }, [missesVariant]);

  // A device retired, brought back or renamed on this page is saved at once:
  // the form follows, without counting it as a change to save.
  const tracksLive = numbered && inventoryUnits.length > 0;
  const unitsRef = useRef(units);
  unitsRef.current = units;
  useEffect(() => {
    if (!tracksLive) return;
    const next = withLiveUnits(unitsRef.current, inventoryUnits);
    if (next !== unitsRef.current) form.setFieldValue("units", next, { dontUpdateMeta: true });
  }, [form, inventoryUnits, tracksLive]);

  const setUnits = (next: ProductUnitInput[]) => form.setFieldValue("units", next);
  const setQuantity = (value: number) => {
    // Clears the « required » error the last submit left on it.
    form.setFieldMeta("quantity", (prev: QuantityFieldMeta | undefined) => ({
      ...prev,
      errorMap: { ...prev?.errorMap, onSubmit: undefined },
    }));
    form.setFieldValue("quantity", String(value));
  };

  const changeCount = (next: number) => {
    const typed = typing.current;
    typing.current = false;
    if (!numbered) return setQuantity(next);
    if (next >= savedUnits.length) {
      setTypedCount(null);
      setUnits(resizeUnits(units, next));
    } else if (typed) {
      setTypedCount(next);
    } else if (newCount > 0) {
      setUnits(savedUnits);
    } else if (pressing.current) {
      removesOnRelease.current = true;
    } else {
      setRemoving(true);
    }
  };
  const settleCount = () => {
    if (typedCount === null) return;
    setTypedCount(null);
    setUnits(savedUnits);
    setRemoving(true);
  };

  // A figure typed replaces the count: « 1 » typed after « 2 » is not 21 devices.
  const selectCount = ({ target }: SyntheticEvent) => {
    if (target instanceof HTMLInputElement) requestAnimationFrame(() => target.select());
  };

  const context = {
    current: option,
    pricingKind: watchedValues.pricingKind,
    stockKindLocked: stockKindChangeBlockers.length > 0,
    unitCount: savedUnits.length,
  };
  const isLocked = (next: StockOption) => getStockOptionImpact(next, context).blockedByReservations;

  const applyOption = (next: StockOption) => {
    if (next === "units") {
      // Switched off and on again before saving: the saved devices come back.
      const restored = withLiveUnits([], inventoryUnits);
      setUnits(resizeUnits(restored, Math.max(declared, restored.length)));
      if (restored.length > 0) form.setFieldValue("bookingAttributeAxes", savedAxes);
    } else if (numbered) {
      setQuantity(Math.max(1, units.length));
      setUnits([]);
      form.setFieldValue("bookingAttributeAxes", []);
      setWantsVariants(false);
    }
    if (getStockOptionImpact(next, context).switchesToFixedPrice) {
      form.setFieldValue("pricingKind", "fixed");
    }
    const fields = getStockOptionFields(next);
    form.setFieldValue("stockKind", fields.stockKind);
    form.setFieldValue("trackUnits", fields.trackUnits);
  };
  const choose = (next: StockOption) => {
    if (isLocked(next)) return;
    if (getStockOptionImpact(next, context).removesUnits) setConfirmsOff(next);
    else applyOption(next);
  };

  const toggleVariants = (on: boolean) => {
    setWantsVariants(on);
    if (on) {
      if (!numbered) choose("units");
      return;
    }
    form.setFieldValue("bookingAttributeAxes", []);
    setUnits(units.map((unit) => ({ ...unit, attributes: {} })));
  };

  const question = option === "consumable" ? t("questionConsumable") : t("question");
  const activeUnits = inventoryUnits.filter((unit) => unit.lifecycleStatus === "active");
  const lockedNote = isLocked(option === "consumable" ? "quantity" : "consumable")
    ? tForm("stockOptionBlocked")
    : null;

  return (
    <div className="space-y-xxl">
      {option === "untracked" ? (
        <p className="text-body-l">{t("alwaysAvailable")}</p>
      ) : (
        <div
          className="flex flex-wrap items-center justify-between gap-l"
          onInputCapture={() => {
            typing.current = true;
          }}
          onPointerDownCapture={followPress}
          onFocus={selectCount}
          onClick={selectCount}
          onBlur={settleCount}
        >
          <label htmlFor="stock-count" className="text-body-xl font-heavy">
            {question}
          </label>
          <InputQuantity
            id="stock-count"
            touch
            className="[&_[data-slot=input-quantity-decrement]]:w-12 [&_[data-slot=input-quantity-group]]:h-12 [&_[data-slot=input-quantity-increment]]:w-12 [&_input]:w-16 [&_input]:text-body-l! [&_input]:font-heavy"
            value={numbered ? (typedCount ?? units.length) : declared}
            onChange={changeCount}
            min={numbered && savedUnits.length > 0 ? 0 : 1}
            max={numbered ? Math.max(PRODUCT_LIST_LIMITS.units, savedUnits.length) : undefined}
            disabled={disabled}
            ariaLabel={question}
          />
        </div>
      )}

      {option === "quantity" || numbered ? (
        <SwitchLine
          id="stock-numbers"
          strong
          label={t("numbersLabel")}
          help={t("numbersHelp")}
          checked={numbered}
          disabled={disabled}
          onChange={(on) => choose(on ? "units" : "quantity")}
        />
      ) : null}

      {numbered && asksType ? (
        <div role="group" aria-labelledby="stock-type" className="space-y-m">
          <p id="stock-type" className="text-body-l font-heavy">
            {t("typeQuestion")}
          </p>
          <div className="flex flex-wrap gap-m">
            {ASSET_TYPES.map((type) => (
              <Button
                key={type}
                type="button"
                variant={assetType === type ? "default" : "outline"}
                aria-pressed={assetType === type}
                disabled={disabled}
                className="h-11 text-body-l"
                onClick={() => form.setFieldValue("assetType", type)}
              >
                {tAssets(`types.${type}`)}
              </Button>
            ))}
          </div>
        </div>
      ) : null}

      {numbered && newCount > 0 ? (
        <p role="status" className="bg-muted/70 corner-l p-l text-body-l text-pretty">
          {t("newDevices", {
            count: newCount,
            number: exampleNumber,
            // With devices in the list, their numbers show what a number looks like.
            example: savedUnits.length === 0 ? "yes" : "no",
          })}
        </p>
      ) : null}

      {numbered && inventoryUnits.length > 0 ? (
        <ProductUnitsTable units={inventoryUnits} variantAxes={axes} />
      ) : null}

      <StockFold title={t("more")} open={moreOpen} onOpenChange={setMoreOpen}>
        <div className="space-y-xl">
          {option === "quantity" || numbered ? (
            <div className="space-y-l">
              <SwitchLine
                id="stock-variants"
                label={t("variantsQuestion")}
                help={numbered ? t("variantsHelp") : t("variantsNeedNumbers")}
                checked={showsVariants}
                disabled={disabled}
                onChange={toggleVariants}
              />
              {showsVariants && units.length > 0 ? (
                <UnitVariantsEditor
                  bookingAttributeAxes={axes}
                  onBookingAttributeAxesChange={(next) =>
                    form.setFieldValue("bookingAttributeAxes", next)
                  }
                  units={units}
                  onChange={setUnits}
                  unitLabel={(unit, index) =>
                    inventoryUnits.find(({ id }) => id === unit.id)?.assetNumber ??
                    (unit.id
                      ? unit.identifier
                      : t("newDevice", { number: index + 1 - savedUnits.length }))
                  }
                  disabled={disabled}
                  showValidationErrors={showValidationErrors}
                  canDelete={canDelete}
                />
              ) : null}
            </div>
          ) : null}
          {option !== "untracked" ? (
            <SwitchLine
              id="stock-consumable"
              label={t("consumable")}
              help={t("consumableHelp")}
              checked={option === "consumable"}
              disabled={disabled || isLocked(option === "consumable" ? "quantity" : "consumable")}
              onChange={(on) => choose(on ? "consumable" : "quantity")}
            />
          ) : null}
          {option !== "consumable" ? (
            <SwitchLine
              id="stock-untracked"
              label={t("untracked")}
              help={t("untrackedHelp")}
              checked={option === "untracked"}
              disabled={disabled || isLocked(option === "untracked" ? "quantity" : "untracked")}
              onChange={(on) => choose(on ? "untracked" : "quantity")}
            />
          ) : null}
          {lockedNote ? <p className="text-muted-foreground text-body-m">{lockedNote}</p> : null}
          {numbered ? (
            <p className="text-muted-foreground text-body-m text-pretty">{t("detailsHint")}</p>
          ) : null}
        </div>
      </StockFold>

      <RemoveUnitDialog open={removing} units={activeUnits} onOpenChange={setRemoving} />

      <AlertDialog
        open={confirmsOff !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmsOff(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogIcon tone="warning">
              <TriangleAlertIcon />
            </AlertDialogIcon>
            <AlertDialogTitle>{t("numbersOffTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("numbersOffDescription", { count: savedUnits.length })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter variant="stacked">
            <AlertDialogClose render={<Button variant="ghost" size="lg" />}>
              {tCommon("cancel")}
            </AlertDialogClose>
            <AlertDialogClose
              render={<Button size="xl" />}
              onClick={() => {
                if (confirmsOff) applyOption(confirmsOff);
              }}
            >
              {t("numbersOffConfirm")}
            </AlertDialogClose>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
