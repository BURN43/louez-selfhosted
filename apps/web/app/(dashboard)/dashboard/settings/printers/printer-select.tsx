"use client";

import { useId } from "react";

import { useTranslations } from "next-intl";

import type { PrinterRef, StorePrinter } from "@louez/api/contracts/printing";
import { Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@louez/ui";

const UNSET = "";
const keyOf = ({ workstationId, name }: PrinterRef) => `${workstationId}/${name}`;
const nameOf = ({ workstation, name }: StorePrinter) => `${workstation} · ${name}`;

interface PrinterSelectProps {
  label: string;
  hint?: string;
  printers: StorePrinter[];
  value: StorePrinter | null;
  /** Said instead of "not assigned". */
  unsetLabel?: string;
  disabled: boolean;
  onChange: (printer: PrinterRef | null) => void;
}

/** What prints, and the printer it goes to. */
export const PrinterSelect = ({
  label,
  hint,
  printers,
  value,
  unsetLabel,
  disabled,
  onChange,
}: PrinterSelectProps) => {
  const t = useTranslations("printing");
  const id = useId();
  // One that is set but gone stays on the list: a choice never vanishes silently.
  const choices =
    value && !printers.some((printer) => keyOf(printer) === keyOf(value))
      ? [value, ...printers]
      : printers;

  return (
    <div className="flex flex-wrap items-center justify-between gap-m">
      <div className="min-w-0">
        <Label htmlFor={id}>{label}</Label>
        {hint ? <p className="text-muted-foreground text-body-s">{hint}</p> : null}
      </div>
      <Select
        value={value ? keyOf(value) : UNSET}
        disabled={disabled}
        onValueChange={(key) => {
          const printer = choices.find((choice) => keyOf(choice) === key);
          onChange(printer ? { workstationId: printer.workstationId, name: printer.name } : null);
        }}
      >
        <SelectTrigger id={id} className="w-full max-sm:h-11 sm:w-72">
          <SelectValue>{value ? nameOf(value) : (unsetLabel ?? t("unassigned"))}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={UNSET}>{t("unassigned")}</SelectItem>
          {choices.map((printer) => (
            <SelectItem key={keyOf(printer)} value={keyOf(printer)}>
              {nameOf(printer)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
};
