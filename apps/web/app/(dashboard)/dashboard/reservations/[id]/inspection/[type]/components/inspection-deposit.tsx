"use client";

import { useTranslations } from "next-intl";

import { useFormatLocale } from "@/hooks/use-format-locale";
import { Button, Checkbox, Input, Label } from "@louez/ui";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@louez/ui/components/input-group";
import { PlusIcon } from "@louez/ui/icons";
import { formatCurrency, getCurrencySymbol } from "@louez/utils";

import { ReadingSection } from "../../../reservation-reading-sections";
import { parseAmountInput } from "../../../util.payment-amount-input";

/** One amount the team may keep: suggested by what it found, or added by hand. */
export interface DepositDeduction {
  key: string;
  label: string;
  hint?: string;
  /** As typed. */
  amount: string;
  isKept: boolean;
  isOwn: boolean;
  /** Damage is charged without VAT, the rest as a service. */
  kind: "service" | "damage";
  /** The item whose kilometres it charges, while its amount is the one counted. */
  mileageOf?: { reservationItemId: string; productUnitId: string | null };
}

export const toAmountNumber = (typed: string) => {
  const amount = Number(parseAmountInput(typed));
  return Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) / 100 : 0;
};

/** The amounts kept, as the inspection stores them. */
export const keptDeductions = (deductions: readonly DepositDeduction[]) =>
  deductions
    .filter(({ isKept, label, amount }) => isKept && label.trim() && toAmountNumber(amount) > 0)
    .map(({ label, amount, kind, mileageOf }) => ({
      label: label.trim().slice(0, 200),
      amount: toAmountNumber(amount).toFixed(2),
      kind,
      ...(mileageOf ? { mileageOf } : {}),
    }));

interface InspectionDepositProps {
  deposit: { deposit: string; isCollected: boolean };
  customerName: string;
  currency: string;
  deductions: DepositDeduction[];
  /** What could not be counted, and why. */
  notes: string[];
  /** A German store says of each own amount whether it is a damage: it decides the VAT. */
  asksKind: boolean;
  onChange: (key: string, patch: Partial<DepositDeduction>) => void;
  onAdd: () => void;
}

/** What is kept from the deposit, and what goes back. It pays nothing: the report states it. */
export const InspectionDeposit = ({
  deposit,
  customerName,
  currency,
  deductions,
  notes,
  asksKind,
  onChange,
  onAdd,
}: InspectionDepositProps) => {
  const t = useTranslations("dashboard.settings.inspection.deposit");
  const { intl } = useFormatLocale();
  const money = (amount: number) => formatCurrency(amount, currency, intl);
  const kept = keptDeductions(deductions).reduce((sum, { amount }) => sum + Number(amount), 0);
  const refund = Number(deposit.deposit) - kept;

  return (
    <ReadingSection title={t("title")}>
      <p className="-mt-s mb-m text-body-s text-muted-foreground">{t("description")}</p>
      {Number(deposit.deposit) > 0 ? (
        <p className="flex justify-between gap-l py-m text-body-m">
          <span>{deposit.isCollected ? t("collected") : t("agreed")}</span>
          <span className="font-medium tabular-nums">{money(Number(deposit.deposit))}</span>
        </p>
      ) : null}
      <ul className="divide-y divide-border edge-t-s">
        {deductions.map((deduction) => (
          <li key={deduction.key} className="flex items-center gap-l py-m">
            <Checkbox
              checked={deduction.isKept}
              onCheckedChange={(next) => onChange(deduction.key, { isKept: next === true })}
              aria-label={deduction.label || t("reason")}
            />
            <div className="min-w-0 flex-1 text-body-m">
              {deduction.isOwn ? (
                <>
                  <Input
                    value={deduction.label}
                    maxLength={200}
                    placeholder={t("reason")}
                    aria-label={t("reason")}
                    onChange={(event) => onChange(deduction.key, { label: event.target.value })}
                  />
                  {asksKind ? (
                    <Label className="flex min-h-11 items-center gap-m text-body-s font-regular">
                      <Checkbox
                        checked={deduction.kind === "damage"}
                        onCheckedChange={(next) =>
                          onChange(deduction.key, { kind: next === true ? "damage" : "service" })
                        }
                      />
                      {t("isDamage")}
                    </Label>
                  ) : null}
                </>
              ) : (
                <>
                  <span className="block break-words">{deduction.label}</span>
                  {deduction.hint ? (
                    <span className="block text-body-s text-muted-foreground">
                      {deduction.hint}
                    </span>
                  ) : null}
                </>
              )}
            </div>
            <InputGroup className="w-32 shrink-0">
              <InputGroupInput
                inputMode="decimal"
                autoComplete="off"
                className="tabular-nums"
                aria-label={t("amountOf", { reason: deduction.label || t("reason") })}
                value={deduction.amount}
                onChange={(event) =>
                  onChange(deduction.key, {
                    amount: event.target.value.replace(/[^\d.,]/g, "").slice(0, 10),
                    isKept: true,
                  })
                }
              />
              <InputGroupAddon align="inline-end">
                <InputGroupText>{getCurrencySymbol(currency)}</InputGroupText>
              </InputGroupAddon>
            </InputGroup>
          </li>
        ))}
      </ul>
      {notes.map((note) => (
        <p key={note} className="py-m text-body-m text-warning-ink">
          {note}
        </p>
      ))}
      <Button type="button" variant="ghost" touch className="my-s -ms-m" onClick={onAdd}>
        <PlusIcon data-slot="icon" />
        {t("add")}
      </Button>
      <p
        className="flex justify-between gap-l edge-t-s pt-l text-body-l font-semibold"
        aria-live="polite"
      >
        <span className="min-w-0">
          {refund >= 0 ? t("refund", { name: customerName }) : t("owed", { name: customerName })}
        </span>
        <span className="tabular-nums">{money(Math.abs(refund))}</span>
      </p>
      <p className="mt-s text-body-s text-muted-foreground">{t("noPayment")}</p>
    </ReadingSection>
  );
};
