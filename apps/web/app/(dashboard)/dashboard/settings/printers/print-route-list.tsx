"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import {
  A4_DOCUMENT_TYPES,
  PRINT_DOCUMENT_TYPES,
  PRINT_DOCUMENTS,
  type PrintDocumentType,
  type PrinterRef,
} from "@louez/api/contracts/printing";
import { Skeleton } from "@louez/ui";

import { orpc } from "@/lib/orpc/react";

import { PrintRouteOptions } from "./print-route-options";
import { PrinterSelect } from "./printer-select";
import { usePrintingWrite } from "./use-printing-write";

const isSame = (one: PrinterRef | null, other: PrinterRef | null) =>
  one?.workstationId === other?.workstationId && one?.name === other?.name;

/** Which printer takes which document, one line each, saved as chosen. */
export const PrintRouteList = () => {
  const t = useTranslations("printing");
  const { data } = useQuery(orpc.dashboard.printing.routes.queryOptions());
  const setRoute = useMutation(
    usePrintingWrite(orpc.dashboard.printing.setRoute.mutationOptions()),
  );
  if (!data) return <Skeleton className="h-60 w-full corner-m" />;

  const routeOf = (type: PrintDocumentType) =>
    data.routes.find(({ documentType }) => documentType === type);
  const a4Printers = A4_DOCUMENT_TYPES.map((type) => routeOf(type)?.printer ?? null);
  const isShared = a4Printers.every((printer) => isSame(printer, a4Printers[0]));
  const choose = (documentTypes: PrintDocumentType[]) => (printer: PrinterRef | null) =>
    setRoute.mutate({ documentTypes, printer });

  return (
    <section className="bg-card corner-l edge-s" aria-labelledby="print-routes">
      <div className="space-y-xs p-xl">
        <h3 id="print-routes" className="text-body-l font-medium">
          {t("routes")}
        </h3>
        <p className="text-muted-foreground text-body-m">{t("routesText")}</p>
      </div>
      <ul className="divide-border/70 border-border/70 divide-y border-t">
        <li className="bg-muted/50 px-xl py-l">
          <PrinterSelect
            label={t("allA4")}
            printers={data.printers}
            value={isShared ? a4Printers[0] : null}
            unsetLabel={isShared ? undefined : t("various")}
            disabled={setRoute.isPending}
            onChange={choose(A4_DOCUMENT_TYPES)}
          />
        </li>
        {PRINT_DOCUMENT_TYPES.map((type) => {
          const route = routeOf(type);
          return (
            <li key={type} className="space-y-xs px-xl py-l">
              <PrinterSelect
                label={t(`documents.${type}`)}
                hint={type === "invoice" ? t("invoiceHint") : undefined}
                printers={data.printers}
                value={route?.printer ?? null}
                disabled={setRoute.isPending}
                onChange={choose([type])}
              />
              {route && !route.isInstalled ? (
                <p className="text-body-s text-destructive">{t("reasons.printer_missing")}</p>
              ) : null}
              {route ? (
                <PrintRouteOptions route={route} isLabel={PRINT_DOCUMENTS[type] === "label"} />
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
};
