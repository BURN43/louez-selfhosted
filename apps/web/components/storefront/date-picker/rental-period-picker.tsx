"use client";

import type { SeasonalCalendarPricing } from "@/lib/utils/util.storefront-seasonal-pricing";

import { useState } from "react";
import { ArrowRightIcon, CalendarIcon, GlobeIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { Button, PopoverTrigger } from "@louez/ui";
import { useDialogDrawerMediaQuery } from "@louez/ui/hooks/use-dialog-mode";
import { FieldError } from "@louez/ui/components/field";
import { cn } from "@louez/utils";

import { formatRentalPeriod } from "@/lib/utils/store-date";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useBrowserTimezoneCity } from "@/hooks/use-browser-timezone-city";
import {
  validateRentalPeriodSelection,
  type RentalPeriodRules,
} from "@/lib/utils/util.rental-period";

import type { RentalPeriodField, RentalPeriodValue } from "./core/types";
import { DateTimeField } from "./date-time-field";
import { PeriodChip } from "./period-chip";
import { PeriodPopover } from "./period-popover";
import { PeriodSheet } from "./period-sheet";
import { usePeriodIssueMessage } from "./use-period-issue-message";

export type RentalPeriodPickerLayout = "inline" | "button" | "compact" | "sheet";

export interface RentalPeriodPickerProps {
  /**
   * `inline`: two joined fields and a CTA (product page);
   * `button`: one main button holding the period (hero, single product);
   * `compact`: a chip (catalog, header);
   * `sheet`: a controlled modal with no trigger (checkout).
   */
  layout: RentalPeriodPickerLayout;
  /** The committed period; the editor drafts from it. */
  value: RentalPeriodValue | null;
  seasonalPricing?: SeasonalCalendarPricing;
  /** Called when the customer taps "Valider". */
  onChange: (period: RentalPeriodValue) => void;
  /**
   * `inline` only: the CTA under the fields. With a valid period it fires;
   * without one it opens the picker, so it is never disabled.
   */
  onSubmit?: (period: RentalPeriodValue) => void;
  submitLabel?: string;
  /** The editor's own button; "Valider" by default. */
  applyLabel?: string;
  rules: RentalPeriodRules;
  /** Extra calendar floor for callers that only know a minimum date. */
  minDate?: Date;
  /**
   * The one product the period is for (its page): the calendar strikes the
   * days it cannot be booked on, and "Valider" waits for its stock.
   */
  productId?: string;
  /** `sheet` only: controlled visibility. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  title?: string;
  showTimezoneNotice?: boolean;
  className?: string;
  /** `inline` only: the row of fields, and each field. */
  fieldsClassName?: string;
  fieldClassName?: string;
}

const fieldsRowClassName =
  "grid w-full grid-cols-2 divide-x divide-input corner-m edge-s border-input bg-background";
const fieldTriggerClassName = "min-w-0 corner-m px-l py-m text-start hover:bg-muted/50";

/**
 * The one period picker of the storefront. A bottom sheet under `sm`, a
 * popover above, the same editor inside; the layout only decides what the
 * customer taps to open it.
 */
export const RentalPeriodPicker = ({
  layout,
  value,
  seasonalPricing,
  onChange,
  onSubmit,
  submitLabel,
  applyLabel,
  rules,
  minDate,
  productId,
  open: openProp,
  onOpenChange,
  title,
  showTimezoneNotice = false,
  className,
  fieldsClassName,
  fieldClassName,
}: RentalPeriodPickerProps) => {
  const t = useTranslations("storefront.dateSelection");
  const locale = useLocale();
  // A phone on its side has no room for a popover either: the dialog scrolls.
  const isShortScreen = useMediaQuery("(max-height: 500px)");
  const isPhone = useDialogDrawerMediaQuery() || isShortScreen;
  const issueMessage = usePeriodIssueMessage();
  const timezoneCity = useBrowserTimezoneCity(showTimezoneNotice ? rules.timezone : undefined);
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const [initialField, setInitialField] = useState<RentalPeriodField>();

  const open = openProp ?? uncontrolledOpen;
  const setOpen = (next: boolean) => {
    setUncontrolledOpen(next);
    onOpenChange?.(next);
  };

  const validation = validateRentalPeriodSelection({
    start: value?.start,
    end: value?.end,
    rules,
  });
  const committedMessage = value ? issueMessage(validation) : null;

  const handleSubmit = () => {
    if (validation.ok && value && onSubmit) {
      onSubmit(value);
      return;
    }
    setInitialField(undefined);
    setOpen(true);
  };

  const sheet = (
    <PeriodSheet
      seasonalPricing={seasonalPricing}
      open={open}
      onOpenChange={setOpen}
      value={value}
      initialField={initialField}
      rules={rules}
      minDate={minDate}
      title={title}
      productId={productId}
      applyLabel={applyLabel}
      onApply={onChange}
    />
  );

  if (layout === "sheet") {
    return sheet;
  }

  const fields = (["start", "end"] satisfies RentalPeriodField[]).map((field) => {
    const content = (
      <DateTimeField
        label={t(field === "start" ? "startLabel" : "endLabel")}
        value={value?.[field]}
        placeholder={t("chooseDate")}
        timezone={rules.timezone}
      />
    );
    if (isPhone) {
      return (
        <button
          key={field}
          data-period-field={field}
          type="button"
          className={cn(fieldTriggerClassName, fieldClassName)}
          onClick={() => {
            setInitialField(field);
            setOpen(true);
          }}
        >
          {content}
        </button>
      );
    }
    return (
      <PopoverTrigger
        key={field}
        data-period-field={field}
        className={cn(fieldTriggerClassName, fieldClassName)}
        onClick={() => setInitialField(field)}
      >
        {content}
      </PopoverTrigger>
    );
  });

  const cta = onSubmit ? (
    <Button size="xl" className="h-14 w-full" onClick={handleSubmit}>
      {submitLabel ?? t("viewAvailability")}
      <ArrowRightIcon data-icon="end" aria-hidden />
    </Button>
  ) : null;

  const timezoneNotice = timezoneCity ? (
    <p className="flex items-center gap-s text-body-s text-muted-foreground">
      <GlobeIcon className="size-3.5 shrink-0" aria-hidden />
      {t("timezoneNotice", { city: timezoneCity })}
    </p>
  ) : null;

  if (layout === "button") {
    const content = (
      <>
        <CalendarIcon aria-hidden className="size-5.5" />
        <span className="min-w-0 truncate">
          {value
            ? formatRentalPeriod(value.start, value.end, { timezone: rules.timezone, locale })
            : t("choosePeriod")}
        </span>
        <ArrowRightIcon aria-hidden className="ms-auto hidden size-5.5 lg:block" />
      </>
    );
    const buttonClassName =
      "h-14 w-full gap-l text-body-l lg:h-16 lg:px-xxl [&_svg]:mx-zero lg:[&_svg:last-child]:ms-auto lg:[&>span]:w-full lg:[&>span]:gap-l";

    return (
      <div className={cn("flex w-full flex-col gap-m", className)}>
        {isPhone ? (
          <>
            <Button
              size="xl"
              data-period-field="start"
              className={buttonClassName}
              onClick={() => setOpen(true)}
            >
              {content}
            </Button>
            {sheet}
          </>
        ) : (
          <PeriodPopover
            seasonalPricing={seasonalPricing}
            open={open}
            onOpenChange={setOpen}
            value={value}
            rules={rules}
            minDate={minDate}
            productId={productId}
            applyLabel={applyLabel}
            onApply={onChange}
          >
            <Button
              size="xl"
              data-period-field="start"
              className={buttonClassName}
              nativeButton
              render={<PopoverTrigger />}
            >
              {content}
            </Button>
          </PeriodPopover>
        )}
        {committedMessage ? (
          <FieldError role="status" className="text-body-s">
            {committedMessage}
          </FieldError>
        ) : null}
        {timezoneNotice}
      </div>
    );
  }

  if (layout === "compact") {
    if (isPhone) {
      return (
        <>
          <PeriodChip
            period={value}
            timezone={rules.timezone}
            className={className}
            onClick={() => setOpen(true)}
          />
          {sheet}
        </>
      );
    }
    return (
      <PeriodPopover
        seasonalPricing={seasonalPricing}
        open={open}
        onOpenChange={setOpen}
        value={value}
        rules={rules}
        minDate={minDate}
        productId={productId}
        applyLabel={applyLabel}
        onApply={onChange}
      >
        <PeriodChip
          period={value}
          timezone={rules.timezone}
          className={className}
          render={<PopoverTrigger />}
          nativeButton
        />
      </PeriodPopover>
    );
  }

  return (
    <div className={cn("flex flex-col gap-m", className)}>
      {isPhone ? (
        <>
          <div className={cn(fieldsRowClassName, fieldsClassName)}>{fields}</div>
          {sheet}
        </>
      ) : (
        <PeriodPopover
          seasonalPricing={seasonalPricing}
          open={open}
          onOpenChange={setOpen}
          value={value}
          initialField={initialField}
          rules={rules}
          minDate={minDate}
          productId={productId}
          applyLabel={applyLabel}
          onApply={onChange}
        >
          <div className={cn(fieldsRowClassName, fieldsClassName)}>{fields}</div>
        </PeriodPopover>
      )}
      {committedMessage ? (
        <FieldError role="status" className="text-body-s">
          {committedMessage}
        </FieldError>
      ) : null}
      {cta}
      {timezoneNotice}
    </div>
  );
};
