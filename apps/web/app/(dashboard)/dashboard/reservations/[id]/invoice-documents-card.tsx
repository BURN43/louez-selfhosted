"use client";

import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";
import { useMutation } from "@tanstack/react-query";
import { Download, RefreshCw } from "lucide-react";

import { Badge, Button, Tooltip, TooltipContent, TooltipTrigger, toastManager } from "@louez/ui";
import { cn, formatCurrency } from "@louez/utils";

import { useFormatLocale } from "@/hooks/use-format-locale";
import { germanDocumentType } from "@/lib/invoicing/german-document";
import { reservationsMutations } from "@/lib/queries/reservations.queries";

import { CancelInvoiceButton } from "./cancel-invoice-button";
import { CorrectInvoiceButton } from "./correct-invoice-dialog";
import { IN_CARD_BUTTON } from "./split-action";

type TransmissionStatus =
  | "not_applicable"
  | "pending"
  | "sent"
  | "validated"
  | "rejected"
  | "failed";

export interface ReservationInvoiceDocument {
  id: string;
  number: string;
  type: "invoice" | "credit_note";
  kind: "initial" | "complementary" | "credit_note";
  issueDate: string;
  totalInclTax: string;
  currency: string;
  transmissionStatus: TransmissionStatus;
  /** The invoice this one corrects or cancels. */
  precedingInvoiceId: string | null;
}

const TRANSMISSION_BADGE_VARIANTS = {
  not_applicable: "expired",
  pending: "pending",
  sent: "progress",
  validated: "success",
  rejected: "failed",
  failed: "failed",
} satisfies Record<TransmissionStatus, "expired" | "pending" | "progress" | "success" | "failed">;

/**
 * One invoice or credit note of the reservation, in its Documents row: its
 * number, type and date, its amount, where its e-invoicing transmission
 * stands (refreshed on demand), and its PDF.
 */
export const InvoiceDocumentRow = ({
  reservationId,
  invoice,
  readOnly = false,
  canRecheck = true,
  german = false,
  isCancelled = false,
}: {
  reservationId: string;
  invoice: ReservationInvoiceDocument;
  /** A landing demo: nothing to download. */
  readOnly?: boolean;
  /** The member may ask the transmission again (`write`). */
  canRecheck?: boolean;
  /** Issued the German way: sent to no platform, corrected and cancelled by documents of their own. */
  german?: boolean;
  isCancelled?: boolean;
}) => {
  const t = useTranslations("dashboard.reservations.invoiceDocuments");
  const locale = useLocale();
  const { intl: formatLocale } = useFormatLocale();
  const router = useRouter();
  // Turning until the page shows the new status.
  const [isRefreshing, startRefresh] = useTransition();
  const { mutate, isPending } = useMutation(reservationsMutations.recheckInvoiceTransmission());
  const lowers = german && invoice.type === "credit_note";
  const isRechecking = isPending || isRefreshing;

  const recheck = () =>
    mutate(
      { invoiceId: invoice.id },
      {
        onSuccess: () => startRefresh(() => router.refresh()),
        onError: () => toastManager.add({ title: t("generationError"), type: "error" }),
      },
    );

  return (
    <li className="flex flex-wrap items-center gap-x-m gap-y-xs edge-t-s border-border py-m first:edge-t-none first:pt-zero">
      {/* Narrow, the files go beneath: a German number is never cut short. */}
      <span
        className={cn(
          "flex min-w-0 flex-1 flex-col",
          german && "basis-full @min-[30rem]/docs:basis-0",
        )}
      >
        <span className="truncate text-body-m">
          {invoice.number}
          <span className="text-muted-foreground">
            {" "}
            · {t(`types.${german ? germanDocumentType(invoice) : invoice.type}`)}
          </span>
        </span>
        <span className="text-body-s text-muted-foreground">
          {new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(
            new Date(`${invoice.issueDate}T12:00:00Z`),
          )}
          {" · "}
          <span className="tabular-nums">
            {formatCurrency(
              Number(invoice.totalInclTax) * (lowers ? -1 : 1),
              invoice.currency,
              formatLocale,
            )}
          </span>
        </span>
      </span>
      <span className={cn("flex items-center gap-xs", german ? "flex-wrap gap-y-l" : "shrink-0")}>
        {isCancelled ? <Badge variant="expired">{t("cancelled")}</Badge> : null}
        {german ? null : (
          <Badge variant={TRANSMISSION_BADGE_VARIANTS[invoice.transmissionStatus]}>
            {t(`transmission.${invoice.transmissionStatus}`)}
          </Badge>
        )}
        {invoice.transmissionStatus !== "not_applicable" ? (
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={t("recheck")}
                  data-attr="reservation-detail.invoice-recheck"
                  disabled={readOnly || !canRecheck || isRechecking}
                  onClick={recheck}
                />
              }
            >
              <RefreshCw className={cn(isRechecking && "animate-spin")} />
            </TooltipTrigger>
            <TooltipContent>{t("recheck")}</TooltipContent>
          </Tooltip>
        ) : null}
        <Button
          size="sm"
          variant="outline"
          className={IN_CARD_BUTTON}
          data-attr="reservation-detail.invoice-download"
          disabled={readOnly}
          render={
            readOnly ? undefined : (
              <a
                href={`/api/reservations/${reservationId}/invoices/${invoice.id}`}
                aria-label={t("downloadNamed", { number: invoice.number })}
              />
            )
          }
        >
          <Download data-slot="icon" />
          {t("download")}
        </Button>
        {german && !lowers && !isCancelled && !readOnly && canRecheck ? (
          <>
            <CorrectInvoiceButton invoiceId={invoice.id} number={invoice.number} />
            <CancelInvoiceButton
              reservationId={reservationId}
              invoiceId={invoice.id}
              number={invoice.number}
            />
          </>
        ) : null}
      </span>
    </li>
  );
};
