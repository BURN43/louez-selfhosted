"use client";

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
} from "@louez/ui";

/**
 * Asks once before a request becomes a booking: one tap used to confirm it,
 * with no way back. It stays open while it runs, and closes either way: a
 * refusal is read in its toast or in the dialog it opens.
 */
export const AcceptRequestDialog = ({
  open,
  onOpenChange,
  customerName,
  onConfirm,
  isPending,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customerName: string;
  onConfirm: () => void;
  isPending: boolean;
}) => {
  const t = useTranslations("dashboard.reservations.phone");
  const tCommon = useTranslations("common");
  return (
    <AlertDialog open={open} onOpenChange={(next) => !isPending && onOpenChange(next)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("acceptTitle")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("acceptDescription", { name: customerName })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter variant="stacked">
          <AlertDialogClose render={<Button variant="ghost" size="lg" disabled={isPending} />}>
            {tCommon("cancel")}
          </AlertDialogClose>
          <Button
            size="xl"
            isPending={isPending}
            data-attr="reservation.accept-confirm"
            onClick={onConfirm}
          >
            {t("accept")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
