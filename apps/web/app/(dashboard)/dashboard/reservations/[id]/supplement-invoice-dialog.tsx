"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Plus, Trash2 } from "lucide-react";

import {
  invoiceSupplementInput,
  type InvoiceSupplementDraft,
  type InvoiceSupplementInput,
} from "@louez/api/contracts/invoices";
import {
  Alert,
  AlertDescription,
  Button,
  Checkbox,
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
  Input,
  Label,
  Skeleton,
  toastManager,
} from "@louez/ui";
import { Field, FieldControl, FieldLabel } from "@louez/ui/components/field";
import {
  RadioCard,
  RadioCardContent,
  RadioCardDescription,
  RadioCardGroup,
  RadioCardTitle,
} from "@louez/ui/components/radio-card";
import { formatCurrency } from "@louez/utils";

import { useFormatLocale } from "@/hooks/use-format-locale";
import { invalidateReservationAll } from "@/lib/orpc/invalidation";
import { orpc } from "@/lib/orpc/react";

import { DraftSummary, ProblemList } from "./issue-invoice-dialog";
import { formatAmountInput, parseAmountInput } from "./util.payment-amount-input";

interface SupplementInvoiceDialogProps {
  reservationId: string;
  customerId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** What the customer still owes after the booking's German invoice, on an invoice of its own. */
export const SupplementInvoiceDialog = ({
  open,
  onOpenChange,
  ...booking
}: SupplementInvoiceDialogProps) => {
  const t = useTranslations("dashboard.invoices");
  const draft = useQuery({
    ...orpc.dashboard.reservations.getInvoiceSupplementDraft.queryOptions({
      input: { reservationId: booking.reservationId },
    }),
    enabled: open,
    staleTime: 0,
    gcTime: 0,
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="sm:max-w-xl">
        {draft.data && !draft.isFetching ? (
          <SupplementForm
            {...booking}
            draft={draft.data}
            onClose={() => onOpenChange(false)}
            onOtherKind={() => void draft.refetch()}
          />
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{t("supplement.title")}</DialogTitle>
              <DialogDescription>{t("supplement.description")}</DialogDescription>
            </DialogHeader>
            <DialogPanel>
              {draft.isError ? (
                <p role="alert" className="text-body-m text-destructive">
                  {t("issue.loadError")}
                </p>
              ) : (
                <Skeleton className="h-48 w-full corner-m" />
              )}
            </DialogPanel>
          </>
        )}
      </DialogPopup>
    </Dialog>
  );
};

interface ChargeRow {
  key: number;
  /** The amount of the return report it stands for. */
  deductionId?: string;
  description: string;
  quantity: string;
  unitPrice: string;
}

// The line goes on a German document, whatever the dashboard's language.
const SERVICES = { late: "Verspätete Rückgabe", cleaning: "Reinigung", km: "Mehrkilometer" };

const SupplementForm = ({
  reservationId,
  customerId,
  draft,
  onClose,
  onOtherKind,
}: {
  reservationId: string;
  customerId: string;
  draft: InvoiceSupplementDraft;
  onClose: () => void;
  /** The return report also keeps amounts of the other kind: they go on an invoice of their own. */
  onOtherKind: () => void;
}) => {
  const t = useTranslations("dashboard.invoices.supplement");
  const tInvoices = useTranslations("dashboard.invoices");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const queryClient = useQueryClient();
  const { intl } = useFormatLocale();
  const money = (amount: string) => formatCurrency(Number(amount), draft.currency, intl);
  const fromReport = (kind: "service" | "damage") =>
    draft.deductions.flatMap((deduction, index) =>
      deduction.kind === kind
        ? [
            {
              key: -1 - index,
              deductionId: deduction.id,
              description: deduction.label,
              quantity: "1",
              unitPrice: formatAmountInput(Number(deduction.amount), intl, 2),
            },
          ]
        : [],
    );
  const [compensation, setCompensation] = useState(
    draft.newItems.length === 0 &&
      draft.deductions.length > 0 &&
      draft.deductions.every(({ kind }) => kind === "damage"),
  );
  const [itemIds, setItemIds] = useState(draft.newItems.map((item) => item.id));
  const [nextKey, setNextKey] = useState(1);
  const emptyRow = (key: number): ChargeRow => ({
    key,
    description: "",
    quantity: "1",
    unitPrice: "",
  });
  const [rows, setRows] = useState<ChargeRow[]>(() => {
    const reported = fromReport(compensation ? "damage" : "service");
    return reported.length > 0 || draft.newItems.length > 0 ? reported : [emptyRow(0)];
  });
  const [useDeposit, setUseDeposit] = useState(draft.deductions.length > 0);
  const [error, setError] = useState<string | null>(null);
  const [checked, setChecked] = useState<InvoiceSupplementInput | null>(null);
  const hasDeposit = Number(draft.depositHeld) > 0;

  const preview = useMutation({
    ...orpc.dashboard.reservations.previewInvoiceSupplement.mutationOptions(),
    onSuccess: (_result, input) => setChecked(input),
    onError: () => setError(t("error")),
  });
  const issue = useMutation({
    ...orpc.dashboard.reservations.issueInvoiceSupplement.mutationOptions(),
    onSuccess: async ({ number }, { compensation: issued }) => {
      await invalidateReservationAll(queryClient, reservationId);
      toastManager.add({ title: t("success", { number }), type: "success" });
      router.refresh();
      if (draft.deductions.some(({ kind }) => (kind === "damage") !== issued)) onOtherKind();
      else onClose();
    },
    onError: () => {
      setChecked(null);
      setError(t("error"));
    },
  });

  /** Fills the empty row rather than leaving it above the new one. */
  const addRow = (row: Partial<ChargeRow>) => {
    setRows([
      ...rows.filter((other) => other.description.trim() || other.unitPrice.trim()),
      { ...emptyRow(nextKey), ...row },
    ]);
    setNextKey(nextKey + 1);
  };
  const setRow = (key: number, change: Partial<ChargeRow>) => {
    setError(null);
    setRows(rows.map((row) => (row.key === key ? { ...row, ...change } : row)));
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (checked) {
      issue.mutate(checked);
      return;
    }
    const charged = rows.filter((row) => row.description.trim() || row.unitPrice.trim());
    const input = invoiceSupplementInput.safeParse({
      reservationId,
      compensation,
      itemIds: compensation ? [] : itemIds,
      deductionIds: charged.flatMap(({ deductionId }) => deductionId ?? []),
      charges: charged.map((row) => ({
        description: row.description,
        quantity: Number(parseAmountInput(row.quantity)),
        unitPrice: parseAmountInput(row.unitPrice),
      })),
      useDeposit: hasDeposit && useDeposit,
    });
    if (!input.success) {
      setError(t("incomplete"));
      return;
    }
    setError(null);
    preview.mutate(input.data);
  };
  const result = checked ? preview.data : null;

  return (
    <form className="contents" onSubmit={submit}>
      <DialogHeader>
        <DialogTitle>{t("title")}</DialogTitle>
        <DialogDescription>
          {result && !result.draft
            ? tInvoices("issue.missing")
            : t(result ? "previewDescription" : "description")}
        </DialogDescription>
      </DialogHeader>
      <DialogPanel className="flex flex-col gap-xl">
        {result ? (
          result.draft ? (
            <DraftSummary draft={result.draft} />
          ) : (
            <ProblemList problems={result.problems} customerId={customerId} />
          )
        ) : (
          <>
            <RadioCardGroup
              aria-label={t("kindLabel")}
              density="row"
              value={compensation ? "damage" : "service"}
              onValueChange={(next) => {
                const kind = next === "damage" ? "damage" : "service";
                if ((kind === "damage") === compensation) return;
                const typed = rows.filter(
                  (row) => !row.deductionId && (row.description.trim() || row.unitPrice.trim()),
                );
                const nextRows = [...fromReport(kind), ...typed];
                setRows(nextRows.length > 0 ? nextRows : [emptyRow(0)]);
                setCompensation(kind === "damage");
                setError(null);
              }}
            >
              {(["service", "damage"] as const).map((kind) => (
                <RadioCard key={kind} value={kind}>
                  <RadioCardContent>
                    <RadioCardTitle>{t(`${kind}.title`)}</RadioCardTitle>
                    <RadioCardDescription>{t(`${kind}.description`)}</RadioCardDescription>
                  </RadioCardContent>
                </RadioCard>
              ))}
            </RadioCardGroup>
            {compensation ? (
              <Alert variant="warning">
                <AlertDescription>{t("damage.hint")}</AlertDescription>
              </Alert>
            ) : null}

            {!compensation && draft.newItems.length > 0 ? (
              <fieldset className="flex flex-col">
                <legend className="mb-s text-body-m font-medium">{t("newItems")}</legend>
                {draft.newItems.map((item) => (
                  <Label key={item.id} className="flex min-h-11 items-center gap-m font-regular">
                    <Checkbox
                      checked={itemIds.includes(item.id)}
                      onCheckedChange={(next) =>
                        setItemIds(
                          next === true
                            ? [...itemIds, item.id]
                            : itemIds.filter((id) => id !== item.id),
                        )
                      }
                    />
                    <span className="min-w-0 flex-1 break-words">{item.description}</span>
                    <span className="tabular-nums">{money(item.total)}</span>
                  </Label>
                ))}
              </fieldset>
            ) : null}

            {rows.some((row) => row.deductionId) ? (
              <p className="text-body-m text-muted-foreground">{t("fromReport")}</p>
            ) : null}
            {rows.length > 0 ? (
              <ul className="flex flex-col gap-l">
                {rows.map((row) => (
                  <li
                    key={row.key}
                    className="grid grid-cols-[1fr_1fr_auto] items-end gap-m sm:grid-cols-[1fr_5rem_7rem_auto]"
                  >
                    <Field className="max-sm:col-span-3">
                      <FieldLabel>{t("lineDescription")}</FieldLabel>
                      <FieldControl
                        render={
                          <Input
                            value={row.description}
                            maxLength={200}
                            onChange={(event) =>
                              setRow(row.key, { description: event.target.value })
                            }
                          />
                        }
                      />
                    </Field>
                    <Field>
                      <FieldLabel>{t("quantity")}</FieldLabel>
                      <FieldControl
                        render={
                          <Input
                            value={row.quantity}
                            inputMode="decimal"
                            autoComplete="off"
                            onChange={(event) => setRow(row.key, { quantity: event.target.value })}
                          />
                        }
                      />
                    </Field>
                    <Field>
                      <FieldLabel>{t("unitPrice")}</FieldLabel>
                      <FieldControl
                        render={
                          <Input
                            value={row.unitPrice}
                            inputMode="decimal"
                            autoComplete="off"
                            onChange={(event) => setRow(row.key, { unitPrice: event.target.value })}
                          />
                        }
                      />
                    </Field>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="max-sm:size-11"
                      aria-label={t("remove")}
                      onClick={() => setRows(rows.filter((other) => other.key !== row.key))}
                    >
                      <Trash2 />
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="flex flex-wrap gap-s">
              {compensation ? null : (
                <>
                  {(["late", "cleaning", "km"] as const).map((service) => (
                    <Button
                      key={service}
                      type="button"
                      size="sm"
                      variant="outline"
                      className="max-sm:min-h-11"
                      onClick={() =>
                        addRow({
                          description: SERVICES[service],
                          ...(service === "km"
                            ? {
                                quantity: "",
                                unitPrice: draft.extraKmPrice
                                  ? formatAmountInput(Number(draft.extraKmPrice), intl, 2)
                                  : "",
                              }
                            : {}),
                        })
                      }
                    >
                      <Plus data-slot="icon" />
                      {t(`services.${service}`)}
                    </Button>
                  ))}
                </>
              )}
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="max-sm:min-h-11"
                onClick={() => {
                  setRows([...rows, emptyRow(nextKey)]);
                  setNextKey(nextKey + 1);
                }}
              >
                <Plus data-slot="icon" />
                {t("addLine")}
              </Button>
            </div>
            <p className="text-body-s text-muted-foreground">
              {t(compensation ? "priceWithoutTax" : "priceWithTax")}
            </p>
            {hasDeposit ? (
              <Label className="flex min-h-11 items-center gap-m font-regular">
                <Checkbox
                  checked={useDeposit}
                  onCheckedChange={(next) => setUseDeposit(next === true)}
                />
                <span>{t("useDeposit", { amount: money(draft.depositHeld) })}</span>
              </Label>
            ) : null}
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
        {result && !result.draft ? null : (
          // A key of its own: a double click on "preview" never issues.
          <Button
            key={checked ? "issue" : "preview"}
            type="submit"
            size="xl"
            data-attr={`reservation-detail.invoice-supplement-${checked ? "issue" : "preview"}`}
            isPending={preview.isPending || issue.isPending}
          >
            {checked ? tInvoices("issue.confirm") : tInvoices("preview")}
          </Button>
        )}
      </DialogFooter>
    </form>
  );
};
