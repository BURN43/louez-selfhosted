"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import { correctInvoiceInput, type CorrectInvoiceInput } from "@louez/api/contracts/invoices";
import {
  Button,
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
  Input,
  Skeleton,
  toastManager,
} from "@louez/ui";
import { Field, FieldControl, FieldLabel } from "@louez/ui/components/field";
import { RadioCard, RadioCardGroup, RadioCardTitle } from "@louez/ui/components/radio-card";
import { formatCurrency } from "@louez/utils";

import { useFormatLocale } from "@/hooks/use-format-locale";
import { apiErrorCode } from "@/lib/orpc/errors";
import { orpc } from "@/lib/orpc/react";

import { IN_CARD_BUTTON } from "./split-action";
import { parseAmountInput } from "./util.payment-amount-input";

/** Lowers an issued German invoice by a document of its own, previewed before it is issued. */
export const CorrectInvoiceButton = ({
  invoiceId,
  number,
}: {
  invoiceId: string;
  number: string;
}) => {
  const t = useTranslations("dashboard.invoices.correct");
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        className={IN_CARD_BUTTON}
        aria-label={t("actionNamed", { number })}
        data-attr="reservation-detail.invoice-correct"
        onClick={() => setOpen(true)}
      >
        {t("action")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogPopup className="sm:max-w-lg">
          {open ? (
            <CorrectionForm invoiceId={invoiceId} number={number} onClose={() => setOpen(false)} />
          ) : null}
        </DialogPopup>
      </Dialog>
    </>
  );
};

const CorrectionForm = ({
  invoiceId,
  number,
  onClose,
}: {
  invoiceId: string;
  number: string;
  onClose: () => void;
}) => {
  const t = useTranslations("dashboard.invoices.correct");
  const tInvoices = useTranslations("dashboard.invoices");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const { intl } = useFormatLocale();
  const [mode, setMode] = useState<"discount" | "lines">("discount");
  const [discount, setDiscount] = useState("");
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checked, setChecked] = useState<CorrectInvoiceInput | null>(null);

  const draft = useQuery({
    ...orpc.dashboard.reservations.getInvoiceCorrectionDraft.queryOptions({
      input: { invoiceId },
    }),
    staleTime: 0,
    gcTime: 0,
  });
  const onError = (failure: unknown) => {
    setChecked(null);
    setError(apiErrorCode(failure) === "INVOICE_CORRECTION_AMOUNT" ? t("tooHigh") : t("error"));
  };
  const preview = useMutation({
    ...orpc.dashboard.reservations.previewInvoiceCorrection.mutationOptions(),
    onSuccess: (_result, input) => setChecked(input),
    onError,
  });
  const issue = useMutation({
    ...orpc.dashboard.reservations.correctInvoice.mutationOptions(),
    onSuccess: (result) => {
      toastManager.add({ title: t("success", { number: result.number }), type: "success" });
      onClose();
      router.refresh();
    },
    onError,
  });
  const money = (amount: string) =>
    formatCurrency(Number(amount), draft.data?.currency ?? "EUR", intl);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (checked) {
      issue.mutate(checked);
      return;
    }
    const input = correctInvoiceInput.safeParse({
      invoiceId,
      reason,
      change:
        mode === "discount"
          ? { discount: parseAmountInput(discount) }
          : {
              lines: Object.entries(amounts)
                .filter(([, amount]) => amount.trim())
                .map(([lineId, amount]) => ({ lineId, amount: parseAmountInput(amount) })),
            },
    });
    if (!input.success) {
      setError(t(reason.trim() ? "amountMissing" : "reasonMissing"));
      return;
    }
    setError(null);
    preview.mutate(input.data);
  };
  const result = checked ? preview.data : null;

  return (
    <form className="contents" onSubmit={submit}>
      <DialogHeader>
        <DialogTitle className="pe-xxl">{t("title", { number })}</DialogTitle>
        <DialogDescription>{t(result ? "previewDescription" : "description")}</DialogDescription>
      </DialogHeader>
      <DialogPanel className="flex flex-col gap-xl">
        {draft.isError ? (
          <p role="alert" className="text-body-m text-destructive">
            {tInvoices("issue.loadError")}
          </p>
        ) : !draft.data ? (
          <Skeleton className="h-48 w-full corner-m" />
        ) : result ? (
          <dl className="flex flex-col gap-s text-body-m">
            {[
              [t("before"), money(draft.data.total)],
              [t("lowered"), `−${money(result.totalInclTax)}`],
              ...(Number(result.totalTax) > 0
                ? [[t("taxIncluded"), `−${money(result.totalTax)}`]]
                : []),
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-l">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="text-right tabular-nums">{value}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-l edge-t-s border-border pt-s font-medium">
              <dt>{t("after")}</dt>
              <dd className="text-right tabular-nums">{money(result.newTotal)}</dd>
            </div>
            <div className="flex flex-col pt-s">
              <dt className="text-muted-foreground">{t("reason")}</dt>
              <dd className="break-words">{checked?.reason}</dd>
            </div>
          </dl>
        ) : (
          <>
            <RadioCardGroup
              aria-label={t("modeLabel")}
              density="row"
              value={mode}
              onValueChange={(next) => {
                setMode(next as typeof mode);
                setError(null);
              }}
            >
              {(["discount", "lines"] as const).map((value) => (
                <RadioCard key={value} value={value}>
                  <RadioCardTitle className="font-regular">{t(`mode.${value}`)}</RadioCardTitle>
                </RadioCard>
              ))}
            </RadioCardGroup>
            {mode === "discount" ? (
              <Field>
                <FieldLabel>{t("amount", { max: money(draft.data.total) })}</FieldLabel>
                <FieldControl
                  render={
                    <Input
                      value={discount}
                      inputMode="decimal"
                      autoComplete="off"
                      onChange={(event) => setDiscount(event.target.value)}
                    />
                  }
                />
              </Field>
            ) : (
              <ul className="flex flex-col gap-l">
                {draft.data.lines.map((line) => (
                  <li key={line.lineId}>
                    <Field>
                      <FieldLabel className="break-words">
                        {t("lineAmount", {
                          name: line.description,
                          max: money(line.remaining),
                        })}
                      </FieldLabel>
                      <FieldControl
                        render={
                          <Input
                            value={amounts[line.lineId] ?? ""}
                            inputMode="decimal"
                            autoComplete="off"
                            onChange={(event) =>
                              setAmounts({ ...amounts, [line.lineId]: event.target.value })
                            }
                          />
                        }
                      />
                    </Field>
                  </li>
                ))}
              </ul>
            )}
            <Field>
              <FieldLabel>{t("reason")}</FieldLabel>
              <FieldControl
                render={
                  <Input
                    value={reason}
                    maxLength={300}
                    placeholder={t("reasonPlaceholder")}
                    onChange={(event) => setReason(event.target.value)}
                  />
                }
              />
            </Field>
          </>
        )}
        {error ? (
          <p role="alert" className="text-body-m text-destructive">
            {error}
          </p>
        ) : null}
      </DialogPanel>
      <DialogFooter variant="stacked">
        <Button
          type="button"
          variant="ghost"
          size="lg"
          onClick={() => (checked ? setChecked(null) : onClose())}
        >
          {checked ? tCommon("back") : tCommon("cancel")}
        </Button>
        {/* A key of its own: a double click on "preview" never issues. */}
        <Button
          key={checked ? "issue" : "preview"}
          type="submit"
          size="xl"
          data-attr={`reservation-detail.invoice-correct-${checked ? "issue" : "preview"}`}
          disabled={!draft.data}
          isPending={preview.isPending || issue.isPending}
        >
          {checked ? t("confirm") : tInvoices("preview")}
        </Button>
      </DialogFooter>
    </form>
  );
};
