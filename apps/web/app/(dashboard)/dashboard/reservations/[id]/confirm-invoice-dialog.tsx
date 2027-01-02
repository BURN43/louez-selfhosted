"use client";

import { useState } from "react";

import { useTranslations } from "next-intl";

import {
  Button,
  Checkbox,
  Dialog,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
  Label,
} from "@louez/ui";

interface ConfirmInvoiceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Where the invoice goes when it is sent. */
  to: string;
  onIssue: (sendToCustomer: boolean) => void;
}

/** Issuing an invoice, and sending it along: asked only where it can be sent. */
export const ConfirmInvoiceDialog = ({
  open,
  onOpenChange,
  to,
  onIssue,
}: ConfirmInvoiceDialogProps) => {
  const t = useTranslations("dashboard.reservations");
  const tCommon = useTranslations("common");
  const [isSent, setIsSent] = useState(true);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t("invoiceDocuments.generate")}</DialogTitle>
        </DialogHeader>
        <DialogPanel>
          <Label className="flex min-h-11 cursor-pointer items-center gap-m font-regular">
            <Checkbox checked={isSent} onCheckedChange={setIsSent} />
            <span className="min-w-0">
              {t("documentEmail.send")}
              <span className="block text-body-s text-muted-foreground [overflow-wrap:anywhere]">
                {to}
              </span>
            </span>
          </Label>
        </DialogPanel>
        <DialogFooter>
          <Button
            variant="outline"
            className="min-h-11 sm:min-h-9"
            onClick={() => onOpenChange(false)}
          >
            {tCommon("cancel")}
          </Button>
          <Button
            className="min-h-11 sm:min-h-9"
            onClick={() => {
              onOpenChange(false);
              onIssue(isSent);
            }}
          >
            {t("counter.action.generate")}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
};
