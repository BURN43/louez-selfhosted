"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
  toastManager,
} from "@louez/ui";

import { invalidateReservationAll } from "@/lib/orpc/invalidation";
import { orpc } from "@/lib/orpc/react";

import { IN_CARD_BUTTON } from "./split-action";

/** Issues the invoice that cancels this one, after asking: neither can be undone. */
export const CancelInvoiceButton = ({
  reservationId,
  invoiceId,
  number,
}: {
  reservationId: string;
  invoiceId: string;
  number: string;
}) => {
  const t = useTranslations("dashboard.invoices.cancel");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const cancel = useMutation({
    ...orpc.dashboard.reservations.cancelInvoice.mutationOptions(),
    onSuccess: async ({ number: cancellation }) => {
      // A later charge settled from the deposit gives it back: the page's payments change.
      await invalidateReservationAll(queryClient, reservationId);
      toastManager.add({ title: t("success", { number: cancellation }), type: "success" });
      setConfirming(false);
      router.refresh();
    },
    onError: () => toastManager.add({ title: t("error"), type: "error" }),
  });

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        className={IN_CARD_BUTTON}
        aria-label={t("actionNamed", { number })}
        data-attr="reservation-detail.invoice-cancel"
        onClick={() => setConfirming(true)}
      >
        {t("action")}
      </Button>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("title", { number })}</AlertDialogTitle>
            <AlertDialogDescription>{t("description")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter variant="stacked">
            <AlertDialogClose render={<Button type="button" variant="ghost" size="lg" />}>
              {tCommon("cancel")}
            </AlertDialogClose>
            <Button
              type="button"
              variant="destructive"
              size="xl"
              isPending={cancel.isPending}
              onClick={() => cancel.mutate({ invoiceId })}
            >
              {t("confirm")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
