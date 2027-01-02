"use client";

import type { ComponentProps } from "react";

import { useMutation, useQuery } from "@tanstack/react-query";
import { ChevronDown, Printer } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";

import type { LabelSize, PrintDocumentType, PrinterRef } from "@louez/api/contracts/printing";
import {
  Button,
  Menu,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuPopup,
  MenuSeparator,
  MenuTrigger,
} from "@louez/ui";
import { ButtonGroup } from "@louez/ui/components/button-group";
import { cn } from "@louez/utils";

import { orpc } from "@/lib/orpc/react";

import { followPrintJob } from "./follow-print-job";

interface PrintButtonProps {
  documentType: PrintDocumentType;
  /** The document; for labels, the units. */
  ids: string[];
  /** Prints without the store's printers: a PDF's address to open, or the page's own way. */
  browser: string | (() => void);
  /** The labels shown, null for sheets of A4. Left out, the ones set for the printer. */
  labelSize?: LabelSize | null;
  /** False while the page still draws what the browser would print. */
  isReady?: boolean;
  disabled?: boolean;
  variant?: ComponentProps<typeof Button>["variant"];
  size?: ComponentProps<typeof Button>["size"];
  className?: string;
}

/**
 * Prints a document where the store set it to go, without a dialog; without
 * such a printer, in the browser. The chevron offers the other ways.
 */
export const PrintButton = ({
  documentType,
  ids,
  browser,
  labelSize,
  isReady = true,
  disabled,
  variant = "outline",
  size = "default",
  className,
}: PrintButtonProps) => {
  const t = useTranslations();
  const router = useRouter();
  const { data } = useQuery({
    ...orpc.dashboard.printing.routes.queryOptions(),
    enabled: !disabled,
  });
  const print = useMutation({
    mutationFn: (printer?: PrinterRef) =>
      followPrintJob(
        () => orpc.dashboard.printing.print.call({ documentType, ids, printer, labelSize }),
        t,
      ),
  });
  const printInBrowser = () =>
    typeof browser === "string" ? void window.open(browser, "_blank") : browser();

  const routed = data?.routes.find((route) => route.documentType === documentType)?.printer;
  const others = (data?.printers ?? []).filter(
    ({ workstationId, name }) => workstationId !== routed?.workstationId || name !== routed.name,
  );
  const half = { variant, size, className: cn("max-sm:h-11", className) };

  return (
    <ButtonGroup className={className}>
      <Button
        {...half}
        disabled={disabled}
        isPending={print.isPending || !isReady}
        onClick={() => (routed ? print.mutate(undefined) : printInBrowser())}
      >
        <Printer data-slot="icon" />
        {t("printing.print")}
      </Button>
      <Menu>
        <MenuTrigger
          render={
            <Button
              {...half}
              disabled={disabled || print.isPending || !isReady}
              aria-label={t("printing.otherWays")}
              className={cn(half.className, "ms-px px-m in-[.theme-lagon]:px-m max-sm:min-w-11")}
            />
          }
        >
          <ChevronDown aria-hidden />
        </MenuTrigger>
        <MenuPopup align="end" className="min-w-56">
          {others.length > 0 ? (
            <MenuGroup>
              <MenuGroupLabel>{t("printing.otherPrinter")}</MenuGroupLabel>
              {others.map(({ workstationId, workstation, name }) => (
                <MenuItem
                  key={`${workstationId}/${name}`}
                  className="max-sm:min-h-11"
                  onClick={() => print.mutate({ workstationId, name })}
                >
                  {workstation} · {name}
                </MenuItem>
              ))}
              <MenuSeparator />
            </MenuGroup>
          ) : null}
          <MenuItem className="max-sm:min-h-11" onClick={printInBrowser}>
            {t("printing.inBrowser")}
          </MenuItem>
          {routed ? null : (
            <MenuItem
              className="max-sm:min-h-11"
              onClick={() => router.push("/dashboard/settings/printers")}
            >
              {t("printing.setUp")}
            </MenuItem>
          )}
        </MenuPopup>
      </Menu>
    </ButtonGroup>
  );
};
