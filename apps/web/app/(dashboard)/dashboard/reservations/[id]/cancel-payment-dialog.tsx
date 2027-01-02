"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Ban } from "lucide-react";

import {
  Button,
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogIcon,
  DialogPanel,
  DialogPopup,
  DialogTitle,
  Label,
  Textarea,
  toastManager,
} from "@louez/ui";
import { FieldError } from "@louez/ui/components/field";

import { invalidateReservationAll } from "@/lib/orpc/invalidation";
import { orpc } from "@/lib/orpc/react";
import { reservationAnalyticsActions } from "@/lib/product-analytics/analytics-events";
import {
  captureReservationActionFailed,
  captureReservationActionStarted,
} from "@/lib/product-analytics/reservation-analytics-client";
import { paymentRefusalKey } from "@/lib/reservations/util.payment-refusal";

interface CancelPaymentDialogProps {
  reservationId: string;
  reservationStatus: string;
  payment: { id: string; type: string; method: string };
  /** Which payment, as its row reads it: kind, method, amount. */
  summary: string;
  onClose: () => void;
}

const REASON_ID = "cancel-payment-reason";

/** Cancels a payment recorded by hand. The reason is asked for: it stays with the payment. */
export const CancelPaymentDialog = ({
  reservationId,
  reservationStatus,
  payment,
  summary,
  onClose,
}: CancelPaymentDialogProps) => {
  const t = useTranslations("dashboard.reservations");
  const tCommon = useTranslations("common");
  const tErrors = useTranslations("errors");
  const queryClient = useQueryClient();
  const [reason, setReason] = useState("");
  const [missing, setMissing] = useState(false);
  const reasonRef = useRef<HTMLTextAreaElement>(null);

  const cancelMutation = useMutation(
    orpc.dashboard.reservations.cancelPayment.mutationOptions({
      onSuccess: async () => {
        await invalidateReservationAll(queryClient, reservationId);
      },
    }),
  );

  const handleCancel = async () => {
    const typed = reason.trim();
    if (!typed) {
      setMissing(true);
      reasonRef.current?.focus();
      return;
    }
    const action = reservationAnalyticsActions.cancelPayment;
    const startedAt = captureReservationActionStarted({
      reservationId,
      reservationStatus,
      action,
      properties: { payment_type: payment.type, payment_method: payment.method },
    });
    try {
      await cancelMutation.mutateAsync({ paymentId: payment.id, reason: typed });
      toastManager.add({ title: t("payment.cancelled"), type: "success" });
      onClose();
    } catch (error) {
      captureReservationActionFailed({
        reservationId,
        reservationStatus,
        action,
        startedAt,
        error,
      });
      toastManager.add({ title: tErrors(paymentRefusalKey(error) ?? "generic"), type: "error" });
    }
  };

  return (
    // Stays open while the payment is cancelled: a refusal lands beside what was typed.
    <Dialog open onOpenChange={(open) => !open && !cancelMutation.isPending && onClose()}>
      <DialogPopup className="max-w-sm">
        <DialogHeader>
          <DialogIcon tone="destructive">
            <Ban />
          </DialogIcon>
          <DialogTitle>{t("payment.cancelTitle")}</DialogTitle>
          <DialogDescription>
            <span className="mb-xs block font-medium text-foreground tabular-nums">{summary}</span>
            {t("payment.cancelDescription")}
          </DialogDescription>
        </DialogHeader>
        <DialogPanel>
          <div className="space-y-m">
            <Label htmlFor={REASON_ID}>{t("payment.cancelReason")}</Label>
            <Textarea
              ref={reasonRef}
              id={REASON_ID}
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
                setMissing(false);
              }}
              placeholder={t("payment.cancelReasonPlaceholder")}
              rows={3}
              maxLength={500}
              required
              aria-invalid={missing ? true : undefined}
              aria-describedby={missing ? `${REASON_ID}-error` : undefined}
              className="resize-none sm:text-body-l"
            />
            <FieldError id={`${REASON_ID}-error`}>
              {missing && tErrors("cancellationReasonRequired")}
            </FieldError>
          </div>
        </DialogPanel>
        <DialogFooter variant="stacked">
          <Button variant="ghost" size="lg" onClick={onClose} disabled={cancelMutation.isPending}>
            {tCommon("close")}
          </Button>
          <Button
            variant="destructive"
            size="xl"
            onClick={handleCancel}
            isPending={cancelMutation.isPending}
          >
            {t("payment.cancelAction")}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
};
