"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";

import {
  Badge,
  Button,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@louez/ui";
import { formatCurrency } from "@louez/utils";

import { LIST_TABLE_FRAME } from "@/components/dashboard/shared/list-toolbar";
import { useFormatLocale } from "@/hooks/use-format-locale";

import type { InvoiceListItem } from "./queries";

/**
 * One row per invoice or cancellation: its files, and its booking, where it is cancelled. A
 * phone keeps the number, the amount and the files; the rest reads under the number.
 */
export const InvoicesTable = ({ invoices }: { invoices: InvoiceListItem[] }) => {
  const t = useTranslations("dashboard.invoices");
  const format = useFormatter();
  const { intl } = useFormatLocale();

  return (
    <div className={LIST_TABLE_FRAME}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("columns.number")}</TableHead>
            <TableHead className="max-md:hidden">{t("columns.date")}</TableHead>
            <TableHead className="max-md:hidden">{t("columns.customer")}</TableHead>
            <TableHead className="max-md:hidden">{t("columns.reservation")}</TableHead>
            <TableHead className="text-right">{t("columns.total")}</TableHead>
            <TableHead className="text-right">{t("columns.files")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {invoices.map((invoice) => {
            const date = format.dateTime(new Date(`${invoice.issueDate}T12:00:00Z`), {
              dateStyle: "medium",
              timeZone: "UTC",
            });
            const booking = `/dashboard/reservations/${invoice.reservationId}`;
            const file = `/api/reservations/${invoice.reservationId}/invoices/${invoice.id}`;
            return (
              <TableRow key={invoice.id}>
                <TableCell className="whitespace-normal">
                  <Link
                    href={booking}
                    className="font-medium whitespace-nowrap underline-offset-4 hover:underline max-md:inline-flex max-md:min-h-11 max-md:items-center"
                  >
                    {invoice.number}
                  </Link>
                  {invoice.document !== "invoice" || invoice.isCancelled ? (
                    <Badge variant="expired" className="ms-s max-md:ms-zero">
                      {invoice.isCancelled || invoice.document === "invoice"
                        ? t("status.cancelled")
                        : t(`status.${invoice.document}`)}
                    </Badge>
                  ) : null}
                  <span className="block text-body-s text-muted-foreground md:hidden">
                    {date}
                    <span className="block break-words">{invoice.customerName}</span>
                  </span>
                </TableCell>
                <TableCell className="text-muted-foreground max-md:hidden">{date}</TableCell>
                <TableCell className="whitespace-normal max-md:hidden">
                  {invoice.customerName}
                </TableCell>
                <TableCell className="text-muted-foreground max-md:hidden">
                  #{invoice.reservationNumber}
                </TableCell>
                <TableCell className="text-right font-medium tabular-nums">
                  {formatCurrency(
                    Number(invoice.totalInclTax) * (invoice.type === "credit_note" ? -1 : 1),
                    invoice.currency,
                    intl,
                  )}
                </TableCell>
                <TableCell>
                  <span className="flex justify-end gap-xs max-md:flex-col max-md:items-end">
                    {(["pdf", "xml"] as const).map((kind) => (
                      <Button
                        key={kind}
                        size="sm"
                        variant={kind === "pdf" ? "outline" : "ghost"}
                        className="max-md:min-h-11 max-md:min-w-14"
                        render={
                          <a
                            href={kind === "pdf" ? file : `${file}?format=xml`}
                            aria-label={t("download", {
                              format: kind.toUpperCase(),
                              number: invoice.number,
                            })}
                          />
                        }
                      >
                        {kind.toUpperCase()}
                      </Button>
                    ))}
                  </span>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
};
