"use client";

import { useRouter } from "next/navigation";

import { useMutation } from "@tanstack/react-query";
import { TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";

import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogIcon,
  AlertDialogTitle,
  Button,
  toastManager,
} from "@louez/ui";

import { apiErrorText } from "@/lib/orpc/errors";
import { incidentsMutations } from "@/lib/queries/incidents.queries";

interface UnsafeItem {
  reservationItemId: string;
  productUnitId: string | null;
  name: string;
  /** What is wrong with it, in one line. */
  defects: string;
}

interface UnsafeHandoverDialogProps {
  reservationId: string;
  /** The items not to be used; the dialog is open while there are any. */
  items: UnsafeItem[];
  onHandOver: () => void;
  onClose: () => void;
}

/**
 * Before an item goes out that the team itself marked as not to be used:
 * taken out of the offer as a reported problem does, or handed over knowingly.
 */
export const UnsafeHandoverDialog = ({
  reservationId,
  items,
  onHandOver,
  onClose,
}: UnsafeHandoverDialogProps) => {
  const t = useTranslations("dashboard.settings.inspection.defects");
  const tCommon = useTranslations("common");
  const tErrors = useTranslations("errors");
  const router = useRouter();
  const report = useMutation(incidentsMutations.create());

  const block = async ({ reservationItemId, productUnitId, defects }: UnsafeItem) => {
    try {
      await report.mutateAsync({
        reservationId,
        reservationItemId,
        productUnitId,
        kind: "defect",
        occurredAt: new Date(),
        place: null,
        description: defects,
        isWholeItem: null,
        usability: "unusable",
        othersInvolved: null,
        policeStation: null,
        policeReference: null,
        photos: [],
        isBlocked: true,
        rentDecision: "open",
        rentReduction: null,
        depositDecision: "unchanged",
      });
    } catch (error) {
      toastManager.add({ title: apiErrorText(error, tErrors), type: "error" });
      return;
    }
    toastManager.add({ title: t("blocked"), description: t("blockedHint"), type: "success" });
    router.push(`/dashboard/reservations/${reservationId}`);
    router.refresh();
  };

  return (
    <AlertDialog open={items.length > 0} onOpenChange={(open) => (open ? undefined : onClose())}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogIcon tone="destructive">
            <TriangleAlert />
          </AlertDialogIcon>
          <AlertDialogTitle>{t("unsafe")}</AlertDialogTitle>
          <AlertDialogDescription>{t("unsafeHint")}</AlertDialogDescription>
        </AlertDialogHeader>
        <ul className="grid gap-l px-xl pb-l">
          {items.map((item) => (
            <li key={`${item.reservationItemId}-${item.productUnitId}`} className="grid gap-s">
              <p className="text-body-m font-medium break-words">{item.name}</p>
              <p className="text-body-m break-words">{item.defects}</p>
              <Button
                type="button"
                touch
                isPending={report.isPending}
                onClick={() => void block(item)}
              >
                {t("block")}
              </Button>
            </li>
          ))}
        </ul>
        <AlertDialogFooter>
          <AlertDialogClose render={<Button variant="outline" touch />}>
            {tCommon("cancel")}
          </AlertDialogClose>
          <Button variant="ghost" touch disabled={report.isPending} onClick={onHandOver}>
            {t("handOver")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
