"use client";

import { useRouter } from "next/navigation";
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

/** Issues the invoice that cancels this one, after asking: neither can be undone. */
export const CancelInvoiceDialog = ({
  reservationId,
  invoiceId,
  number,
  open,
  onOpenChange,
}: {
  reservationId: string;
  invoiceId: string;
  number: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => {
  const t = useTranslations("dashboard.invoices.cancel");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const queryClient = useQueryClient();
  const cancel = useMutation({
    ...orpc.dashboard.reservations.cancelInvoice.mutationOptions(),
    onSuccess: async ({ number: cancellation }) => {
      // A later charge settled from the deposit gives it back: the page's payments change.
      await invalidateReservationAll(queryClient, reservationId);
      toastManager.add({ title: t("success", { number: cancellation }), type: "success" });
      onOpenChange(false);
      router.refresh();
    },
    onError: () => toastManager.add({ title: t("error"), type: "error" }),
  });

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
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
  );
};
