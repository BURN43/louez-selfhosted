"use client";

import {
  ArrowUpRight,
  ClipboardCheck,
  CreditCard,
  FileClock,
  IdCard,
  PenLine,
  Shield,
} from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import {
  Button,
  Checkbox,
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "@louez/ui";
import { cn } from "@louez/utils";

import { CustomerNotePreview } from "@/components/dashboard/customer-note-preview";

import { ActionChecklist, ActionChecklistItem } from "./action-checklist";
import { useReservationMoney } from "./use-reservation-money";
import { isBothDue, type PickupChecklist } from "./util.pickup-checklist";

type RecordKind = "rental" | "deposit" | "both";

interface PickupConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  checklist: PickupChecklist;
  rentalAmount: number;
  rentalPaid: number;
  currency: string;
  customerNote?: string | null;
  acknowledged: boolean;
  onAcknowledgedChange: (acknowledged: boolean) => void;
  onSignInStore: () => void;
  /** Opens the payments card's own dialog, its amount prefilled; `both` the one for the two. */
  onRecord?: (kind: RecordKind, amount: number) => void;
  /**
   * Where the payment dialogs are not at hand (the list), the reservation's
   * page, which opens them on arrival.
   */
  recordHref?: (kind: RecordKind) => string;
  onConfirm: () => void;
  isPending?: boolean;
  readOnly?: boolean;
}

/**
 * "Confirmer le retrait": what the pickup still lacks, one block per point,
 * always in the same order (identity, contract, payment, deposit, preparation), each with
 * the button that settles it. A settled block turns green and stays; a point the
 * reservation does not need (no deposit, no signature asked) is left out.
 */
export const PickupConfirmDialog = ({
  open,
  onOpenChange,
  checklist,
  rentalAmount,
  rentalPaid,
  currency,
  customerNote,
  acknowledged,
  onAcknowledgedChange,
  onSignInStore,
  onRecord,
  recordHref,
  onConfirm,
  isPending = false,
  readOnly = false,
}: PickupConfirmDialogProps) => {
  const t = useTranslations("dashboard.reservations");
  const tCommon = useTranslations("common");
  const money = useReservationMoney(currency);
  const { contract, rental, deposit, preparation, identity, needsAcknowledgement } = checklist;

  const recordButton = (kind: RecordKind, amount: number) => {
    const isBoth = kind === "both";
    const label = isBoth
      ? t("payment.collect.title", { amount: money(amount) })
      : `${t("payment.record")} ${money(amount)}`;
    const look = isBoth
      ? ({ size: "lg", touch: "lg", className: "w-full" } as const)
      : ({ size: "sm", variant: "outline", touch: true } as const);
    const href = recordHref?.(kind);
    return href ? (
      <Button {...look} disabled={readOnly} render={<Link href={href} />}>
        {label}
      </Button>
    ) : (
      <Button {...look} disabled={readOnly || !onRecord} onClick={() => onRecord?.(kind, amount)}>
        {label}
      </Button>
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t("smartActions.pickupConfirmTitle")}</DialogTitle>
          <DialogDescription>{t("smartActions.pickupConfirmDescription")}</DialogDescription>
        </DialogHeader>

        <DialogPanel>
          <div className="space-y-xl">
            <CustomerNotePreview note={customerNote} />

            {isBothDue(checklist) ? (
              <div className="space-y-m">
                {recordButton(
                  "both",
                  Math.round((rental.remaining + deposit.remaining) * 100) / 100,
                )}
                <p className="text-center text-body-m text-muted-foreground tabular-nums">
                  {t("payment.rental")} {money(rental.remaining)} + {t("payment.deposit")}{" "}
                  {money(deposit.remaining)}
                </p>
              </div>
            ) : null}

            <ActionChecklist variant="blocks">
              {identity.warned && (
                <ActionChecklistItem
                  done={false}
                  icon={IdCard}
                  label={t("identity.unchecked")}
                  detail={t("identity.look")}
                />
              )}

              {contract.shown && (
                <ActionChecklistItem
                  done={contract.done}
                  icon={FileClock}
                  label={
                    contract.done
                      ? t("contract.signedBadge")
                      : t("smartActions.warningContractTitle")
                  }
                  detail={
                    contract.done
                      ? undefined
                      : contract.blocking
                        ? t("smartActions.warningContractRequiredDescription")
                        : t("smartActions.warningContractDescription")
                  }
                  actionBelow
                  action={
                    <Button
                      size="sm"
                      variant="outline"
                      touch
                      disabled={readOnly}
                      onClick={onSignInStore}
                    >
                      <PenLine data-slot="icon" />
                      {t("contract.signInStore")}
                    </Button>
                  }
                />
              )}

              {rental.shown && (
                <ActionChecklistItem
                  done={rental.done}
                  icon={CreditCard}
                  label={
                    rental.done
                      ? `${t("payment.rental")} · ${t("smartActions.fullyPaid")}`
                      : t("smartActions.warningPaymentTitle")
                  }
                  detail={
                    rental.done
                      ? undefined
                      : t("smartActions.warningPaymentDescription", {
                          paid: money(rentalPaid),
                          total: money(rentalAmount),
                          remaining: money(rental.remaining),
                        })
                  }
                  actionBelow
                  action={recordButton("rental", rental.remaining)}
                />
              )}

              {deposit.shown && (
                <ActionChecklistItem
                  done={deposit.done}
                  icon={Shield}
                  label={
                    deposit.done
                      ? deposit.authorized
                        ? `${t("payment.deposit")} · ${t("smartActions.authorized")}`
                        : t("payment.depositCollected")
                      : t("smartActions.warningDepositTitle")
                  }
                  detail={
                    deposit.done
                      ? undefined
                      : t("smartActions.warningDepositDescription", {
                          amount: money(deposit.remaining),
                        })
                  }
                  actionBelow
                  action={recordButton("deposit", deposit.remaining)}
                />
              )}

              {preparation.warned && (
                <ActionChecklistItem
                  done={false}
                  icon={ClipboardCheck}
                  label={t("smartActions.warningPreparationTitle")}
                  detail={t("smartActions.warningPreparationDescription")}
                />
              )}
            </ActionChecklist>

            {needsAcknowledgement && (
              <div className="flex items-start space-x-l">
                <Checkbox
                  id="acknowledge-pickup"
                  checked={acknowledged}
                  onCheckedChange={(checked) => onAcknowledgedChange(checked === true)}
                />
                <label
                  htmlFor="acknowledge-pickup"
                  className="cursor-pointer text-body-m text-muted-foreground"
                >
                  {contract.warned && !contract.blocking
                    ? t("smartActions.acknowledgePickupWithoutSignature")
                    : t("smartActions.acknowledgePickupWarnings")}
                </label>
              </div>
            )}
          </div>
        </DialogPanel>

        <DialogFooter>
          <Button
            data-dismiss
            disabled={readOnly}
            variant="ghost"
            onClick={() => onOpenChange(false)}
          >
            {tCommon("cancel")}
          </Button>
          <Button
            onClick={onConfirm}
            isPending={isPending}
            disabled={readOnly || contract.blocking || (needsAcknowledgement && !acknowledged)}
            // Confirming past an acknowledged warning: the action takes the
            // warning colour, so the owner sees they go ahead despite it.
            className={cn(
              needsAcknowledgement &&
                acknowledged &&
                !contract.blocking &&
                "bg-warning text-warning-foreground hover:bg-warning/90 in-[.theme-lagon]:bg-warning in-[.theme-lagon]:text-warning-foreground in-[.theme-lagon]:hover:bg-warning/90",
            )}
          >
            <ArrowUpRight data-slot="icon" />
            {t("smartActions.confirmPickup")}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
};
