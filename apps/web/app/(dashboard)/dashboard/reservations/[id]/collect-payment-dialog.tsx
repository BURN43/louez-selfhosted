"use client";

import { useRef, useState } from "react";

import { useRouter } from "next/navigation";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Banknote, CreditCard, Landmark } from "lucide-react";
import { useTranslations } from "next-intl";

import {
  Button,
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
  ToggleGroup,
  ToggleGroupItem,
  toastManager,
} from "@louez/ui";

import { invalidateReservationAll } from "@/lib/orpc/invalidation";
import { orpc } from "@/lib/orpc/react";
import { paymentRefusalKey } from "@/lib/reservations/util.payment-refusal";

import { useReservationMoney } from "./use-reservation-money";

const METHODS = [
  { id: "cash", Icon: Banknote },
  { id: "card", Icon: CreditCard },
  { id: "transfer", Icon: Landmark },
] as const;
type Method = (typeof METHODS)[number]["id"];

interface CollectPaymentDialogProps {
  open: boolean;
  /** Received, left, or off to record the two apart. */
  onClose: (outcome: "received" | "left" | "separately") => void;
  reservationId: string;
  rental: number;
  deposit: number;
  currency: string;
}

/**
 * The rental and the deposit, received in one go and recorded as two payments.
 * No method is chosen beforehand: the one in the books is the one tapped.
 */
export const CollectPaymentDialog = ({
  open,
  onClose,
  reservationId,
  rental,
  deposit,
  currency,
}: CollectPaymentDialogProps) => {
  const t = useTranslations("dashboard.reservations.payment");
  const tErrors = useTranslations("errors");
  const money = useReservationMoney(currency);
  const router = useRouter();
  const queryClient = useQueryClient();
  const [method, setMethod] = useState<Method | null>(null);
  const isSending = useRef(false);
  const collect = useMutation(
    orpc.dashboard.reservations.collectRentalAndDeposit.mutationOptions({
      onSuccess: async () => {
        await invalidateReservationAll(queryClient, reservationId);
        toastManager.add({ title: t("collect.done"), type: "success" });
        onClose("received");
      },
      onError: (error) => {
        toastManager.add({ title: tErrors(paymentRefusalKey(error) ?? "generic"), type: "error" });
        onClose("left");
      },
      onSettled: () => {
        isSending.current = false;
        router.refresh();
      },
    }),
  );

  const handleReceived = () => {
    if (!method || isSending.current) return;
    isSending.current = true;
    collect.mutate({
      reservationId,
      payload: { method, rental: rental.toFixed(2), deposit: deposit.toFixed(2) },
    });
  };
  const total = money((Math.round(rental * 100) + Math.round(deposit * 100)) / 100);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !collect.isPending && onClose("left")}>
      <DialogPopup className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{t("collect.title", { amount: total })}</DialogTitle>
          <DialogDescription>{t("collect.description")}</DialogDescription>
        </DialogHeader>
        <DialogPanel className="space-y-xl">
          <dl className="divide-y divide-border text-body-l">
            {[
              { label: t("rental"), amount: money(rental) },
              { label: t("deposit"), amount: money(deposit) },
            ].map(({ label, amount }) => (
              <div key={label} className="flex justify-between gap-l py-m">
                <dt>{label}</dt>
                <dd className="tabular-nums">{amount}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-l py-m font-semibold">
              <dt>{t("collect.total")}</dt>
              <dd className="tabular-nums">{total}</dd>
            </div>
          </dl>
          <div className="space-y-m">
            <p id="collect-method" className="text-body-m font-medium">
              {t("collect.method")}
            </p>
            <ToggleGroup
              aria-labelledby="collect-method"
              // `flex-wrap`: tiles of their own, not the segmented well.
              className="w-full flex-col flex-wrap gap-m"
              value={method ? [method] : []}
              onValueChange={([next]) => setMethod((next as Method | undefined) ?? null)}
            >
              {METHODS.map(({ id, Icon }) => (
                <ToggleGroupItem
                  key={id}
                  value={id}
                  className="h-14 w-full justify-start gap-l border-input edge-s px-xl text-body-l data-pressed:border-primary data-pressed:bg-primary/8 data-pressed:text-primary sm:h-12"
                >
                  <Icon aria-hidden className="size-5" />
                  {t(`methods.${id}`)}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        </DialogPanel>
        <DialogFooter variant="stacked">
          <Button
            variant="ghost"
            touch
            disabled={collect.isPending}
            onClick={() => onClose("separately")}
          >
            {t("collect.separately")}
          </Button>
          <Button
            size="xl"
            disabled={!method}
            isPending={collect.isPending}
            data-attr="reservation-detail.collect-received"
            onClick={handleReceived}
          >
            {t("collect.received")}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
};
