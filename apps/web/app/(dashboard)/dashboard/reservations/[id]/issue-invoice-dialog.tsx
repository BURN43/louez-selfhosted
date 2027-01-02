"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useFormatter, useTranslations } from "next-intl";

import type { GermanInvoiceProblem, InvoiceDraft } from "@louez/api/contracts/invoices";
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
  Label,
  Skeleton,
  toastManager,
} from "@louez/ui";
import { formatCurrency } from "@louez/utils";

import { useFormatLocale } from "@/hooks/use-format-locale";
import { apiErrorCode } from "@/lib/orpc/errors";
import { orpc } from "@/lib/orpc/react";
import { reservationsMutations } from "@/lib/queries/reservations.queries";

interface IssueInvoiceDialogProps {
  reservationId: string;
  customerId: string;
  /** The customer's address, where the store can send the invoice to it. */
  sendTo?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * The German invoice of a booking, before it is issued for good: what it will state, or what is
 * still missing and where to fill it in. Sent along, unless the box is unticked.
 */
export const IssueInvoiceDialog = ({
  reservationId,
  customerId,
  sendTo,
  open,
  onOpenChange,
}: IssueInvoiceDialogProps) => {
  const t = useTranslations("dashboard.invoices");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const queryClient = useQueryClient();
  const [isSent, setIsSent] = useState(true);
  const tEmail = useTranslations("dashboard.reservations.documentEmail");
  const draftQuery = useQuery({
    ...orpc.dashboard.reservations.getInvoiceDraft.queryOptions({ input: { reservationId } }),
    enabled: open,
    // What was missing may have been filled in since.
    staleTime: 0,
    gcTime: 0,
  });
  const issue = useMutation({
    ...reservationsMutations.generateInvoice(),
    onSuccess: () => {
      toastManager.add({ title: t("issue.success"), type: "success" });
      onOpenChange(false);
      void queryClient.invalidateQueries({
        queryKey: orpc.dashboard.reservationDocuments.list.key(),
      });
      router.refresh();
    },
    onError: (error) => {
      if (apiErrorCode(error) === "INVOICE_NOT_READY") void draftQuery.refetch();
      toastManager.add({ title: t("issue.error"), type: "error" });
    },
  });
  const result = draftQuery.data;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("issue.title")}</DialogTitle>
          <DialogDescription>
            {result && !result.draft ? t("issue.missing") : t("issue.description")}
          </DialogDescription>
        </DialogHeader>
        <DialogPanel className="flex flex-col gap-l">
          {draftQuery.isError ? (
            <p role="alert" className="text-body-m text-destructive">
              {t("issue.loadError")}
            </p>
          ) : !result || draftQuery.isFetching ? (
            <Skeleton className="h-48 w-full corner-m" />
          ) : result.draft ? (
            <DraftSummary draft={result.draft} />
          ) : (
            <ProblemList problems={result.problems} customerId={customerId} />
          )}
          {result?.hasOtherCharges ? (
            <Alert variant="warning">
              <AlertDescription>{t("issue.otherCharges")}</AlertDescription>
            </Alert>
          ) : null}
          {result?.draft && sendTo ? (
            <Label className="flex min-h-11 cursor-pointer items-center gap-m font-regular">
              <Checkbox checked={isSent} onCheckedChange={setIsSent} />
              <span className="min-w-0">
                {tEmail("send")}
                <span className="block text-body-s text-muted-foreground [overflow-wrap:anywhere]">
                  {sendTo}
                </span>
              </span>
            </Label>
          ) : null}
        </DialogPanel>
        <DialogFooter variant="stacked">
          <Button type="button" variant="ghost" size="lg" onClick={() => onOpenChange(false)}>
            {result && !result.draft ? tCommon("close") : tCommon("cancel")}
          </Button>
          {result?.draft ? (
            <Button
              type="button"
              size="xl"
              data-attr="reservation-detail.invoice-issue"
              isPending={issue.isPending}
              disabled={draftQuery.isFetching}
              onClick={() =>
                issue.mutate({ reservationId, sendToCustomer: sendTo ? isSent : undefined })
              }
            >
              {t("issue.confirm")}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
};

/** An invoice before it is issued: whom, when, how much, and what is left to pay. */
export const DraftSummary = ({ draft }: { draft: NonNullable<InvoiceDraft["draft"]> }) => {
  const t = useTranslations("dashboard.invoices.issue");
  const format = useFormatter();
  const { intl } = useFormatLocale();
  const money = (amount: string) => formatCurrency(Number(amount), draft.currency, intl);
  const day = (date: string) =>
    format.dateTime(new Date(`${date}T12:00:00Z`), { dateStyle: "medium", timeZone: "UTC" });
  const { start, end } = draft.servicePeriod;
  const rows = [
    [t("customer"), draft.customerName],
    [t("period"), start === end ? day(start) : `${day(start)} – ${day(end)}`],
    ...(draft.smallBusiness || draft.compensation
      ? []
      : [
          [t("net"), money(draft.totalExclTax)],
          [t("tax"), money(draft.totalTax)],
        ]),
  ];
  const sums = [
    [t("paid"), money(draft.amountPaid)],
    [t("due"), money(draft.amountDue)],
  ];
  const row = ([label, value]: string[]) => (
    <div key={label} className="flex justify-between gap-l">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right tabular-nums">{value}</dd>
    </div>
  );

  return (
    <dl className="flex flex-col gap-s text-body-m">
      {rows.map(row)}
      <div className="flex justify-between gap-l edge-t-s border-border pt-s font-medium">
        <dt>{t("total")}</dt>
        <dd className="text-right tabular-nums">{money(draft.totalInclTax)}</dd>
      </div>
      {sums.map(row)}
      {draft.smallBusiness ? (
        <p className="text-body-s text-muted-foreground">{t("smallBusiness")}</p>
      ) : null}
      {draft.compensation ? (
        <p className="text-body-s text-muted-foreground">{t("compensation")}</p>
      ) : null}
    </dl>
  );
};

const COMPANY_PROBLEMS: readonly GermanInvoiceProblem[] = [
  "sellerMissing",
  "sellerName",
  "sellerAddress",
  "sellerTaxNumber",
];

/** What keeps an invoice from being issued, with where to fill it in. */
export const ProblemList = ({
  problems,
  customerId,
}: {
  problems: GermanInvoiceProblem[];
  customerId: string;
}) => {
  const t = useTranslations("dashboard.invoices");
  const links = [
    {
      href: "/dashboard/settings/company",
      label: t("missing.openCompany"),
      shown: problems.some((problem) => COMPANY_PROBLEMS.includes(problem)),
    },
    {
      href: `/dashboard/customers/${customerId}`,
      label: t("issue.openCustomer"),
      shown: problems.includes("customerName") || problems.includes("customerAddress"),
    },
    {
      href: "/dashboard/settings/taxes",
      label: t("issue.openTaxes"),
      shown: problems.includes("taxRateMissing"),
    },
  ].filter((link) => link.shown);

  return (
    <>
      <ul className="flex list-disc flex-col gap-s ps-l text-body-m">
        {problems.map((problem) => (
          <li key={problem}>{t(`problems.${problem}`)}</li>
        ))}
      </ul>
      {links.length > 0 ? (
        <div className="flex flex-wrap gap-s">
          {links.map((link) => (
            <Button key={link.href} variant="outline" render={<Link href={link.href} />}>
              {link.label}
            </Button>
          ))}
        </div>
      ) : null}
    </>
  );
};
