"use client";

import { useState } from "react";

import { TriangleAlert } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";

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
} from "@louez/ui";

import type { ExpiredHuUnit } from "@/lib/reservations/unit-hu-expired-refusal";

const MIN_REASON_LENGTH = 3;
const MAX_REASON_LENGTH = 500;

interface ExpiredHuDialogProps {
  /** The units refused; null keeps the dialog closed. */
  units: ExpiredHuUnit[] | null;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void> | void;
  isPending: boolean;
}

/**
 * A pickup refused because a unit's roadworthiness test has run out: the
 * store leaves it there, or hands it over with a reason the history keeps.
 */
export const ExpiredHuDialog = ({ units, onClose, onConfirm, isPending }: ExpiredHuDialogProps) => {
  const t = useTranslations("assets.expiredHu");
  const tCommon = useTranslations("common");
  const format = useFormatter();
  const [reason, setReason] = useState("");
  const close = () => {
    setReason("");
    onClose();
  };

  return (
    <Dialog open={units !== null} onOpenChange={(open) => !open && close()}>
      <DialogPopup>
        <DialogHeader>
          <DialogIcon tone="destructive">
            <TriangleAlert />
          </DialogIcon>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        <DialogPanel>
          <ul className="mb-xl space-y-s text-body-m">
            {units?.map(({ label, productName, until }) => (
              <li key={label} className="break-words">
                <span className="font-medium">{label}</span> {productName}
                <span className="block text-destructive">
                  {t("expiredOn", {
                    date: format.dateTime(new Date(until), {
                      dateStyle: "medium",
                      timeZone: "UTC",
                    }),
                  })}
                </span>
              </li>
            ))}
          </ul>
          <div className="space-y-m">
            <Label htmlFor="expired-hu-reason">{t("reasonLabel")}</Label>
            <Textarea
              id="expired-hu-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={MAX_REASON_LENGTH}
              rows={3}
            />
            <p className="text-body-s text-muted-foreground">{t("reasonHint")}</p>
          </div>
        </DialogPanel>
        <DialogFooter variant="stacked">
          <Button variant="ghost" size="lg" onClick={close}>
            {tCommon("cancel")}
          </Button>
          <Button
            variant="destructive"
            size="xl"
            disabled={reason.trim().length < MIN_REASON_LENGTH}
            isPending={isPending}
            onClick={async () => {
              await onConfirm(reason.trim());
              setReason("");
            }}
          >
            {t("confirm")}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
};
