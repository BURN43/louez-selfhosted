"use client";

import { type FormEvent, useId, useRef, useState } from "react";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { nanoid } from "nanoid";
import { useTranslations } from "next-intl";

import type { ReservationDocuments } from "@louez/api/contracts/reservation-documents";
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
  Input,
  Label,
  Textarea,
  toastManager,
} from "@louez/ui";

import { ShareDocuments, useDocumentLabel } from "@/components/dashboard/share-documents";
import { apiErrorText } from "@/lib/orpc/errors";
import { orpc } from "@/lib/orpc/react";

import { SentDocumentsList } from "./sent-documents-list";

interface SendDocumentsDialogProps {
  reservationId: string;
  data: ReservationDocuments;
  /** The documents ticked when it opens. */
  preselected: readonly string[];
  formatDate: (date: Date) => string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * The reservation's documents to the customer: tick, check the address, send.
 * Mount it anew (a `key`) for each opening: its send has an id of its own.
 */
export const SendDocumentsDialog = ({
  reservationId,
  data,
  preselected,
  formatDate,
  open,
  onOpenChange,
}: SendDocumentsDialogProps) => {
  const t = useTranslations("dashboard.reservations.documentEmail");
  const tCommon = useTranslations("common");
  const tErrors = useTranslations("errors");
  const queryClient = useQueryClient();
  const id = useId();
  const [sendId] = useState(() => nanoid());
  const [keys, setKeys] = useState(() => new Set(preselected));
  const [to, setTo] = useState(data.to);
  const [message, setMessage] = useState("");
  const isSending = useRef(false);
  const send = useMutation(
    orpc.dashboard.reservationDocuments.send.mutationOptions({
      // Sent or not, the history has a new line.
      onSettled: () => {
        isSending.current = false;
        return queryClient.invalidateQueries({
          queryKey: orpc.dashboard.reservationDocuments.list.key(),
        });
      },
    }),
  );

  const toggle = (key: string, checked: boolean) =>
    setKeys((current) => {
      const next = new Set(current);
      if (checked) next.add(key);
      else next.delete(key);
      return next;
    });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    // A double click comes before the button shows it is busy.
    if (isSending.current) return;
    isSending.current = true;
    send.mutate(
      { sendId, reservationId, documents: [...keys], to: to.trim(), message },
      {
        onSuccess: (sent) => {
          toastManager.add({ title: t("sent", { email: sent.to }), type: "success" });
          onOpenChange(false);
        },
        onError: (error) =>
          toastManager.add({
            title: apiErrorText(error, tErrors, "documentEmail.failed"),
            type: "error",
          }),
      },
    );
  };

  const ready = data.canSend && data.documents.length > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="max-w-lg">
        <form className="contents" onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>
              {data.canSend ? t("title") : t("shareNamed", { document: t("documents") })}
            </DialogTitle>
            <DialogDescription>
              {data.canSend ? t("description") : t("shareDescription")}
            </DialogDescription>
          </DialogHeader>
          <DialogPanel>
            {!data.canSend ? (
              <ShareChoice data={data} preselected={preselected} />
            ) : data.documents.length === 0 ? (
              <p className="text-body-m text-muted-foreground">{t("none")}</p>
            ) : (
              <div className="flex flex-col gap-xl">
                <fieldset>
                  <legend className="mb-s text-body-m font-medium">{t("documents")}</legend>
                  {data.documents.map(({ key, name, number }) => (
                    <Label
                      key={key}
                      className="flex min-h-11 cursor-pointer items-center gap-m font-regular"
                    >
                      <Checkbox
                        checked={keys.has(key)}
                        onCheckedChange={(checked) => toggle(key, checked)}
                      />
                      <span className="min-w-0 [overflow-wrap:anywhere]">
                        {t(`types.${name}`)}
                        {number ? <span className="text-muted-foreground"> {number}</span> : null}
                      </span>
                    </Label>
                  ))}
                </fieldset>
                <div className="flex flex-col gap-m">
                  <Label htmlFor={`${id}-to`}>{t("to")}</Label>
                  <Input
                    id={`${id}-to`}
                    required
                    type="email"
                    maxLength={255}
                    value={to}
                    onChange={(event) => setTo(event.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-m">
                  <Label htmlFor={`${id}-message`}>
                    <span>
                      {t("message")}{" "}
                      <span className="font-regular text-muted-foreground">
                        ({tCommon("optional")})
                      </span>
                    </span>
                  </Label>
                  <Textarea
                    id={`${id}-message`}
                    rows={3}
                    maxLength={2000}
                    aria-describedby={`${id}-hint`}
                    value={message}
                    onChange={(event) => setMessage(event.target.value)}
                  />
                  <p id={`${id}-hint`} className="text-body-s text-muted-foreground">
                    {t("messageHint")}
                  </p>
                </div>
                {/* The phone's page has no documents section, where the history shows. */}
                {data.sent.length > 0 ? (
                  <div className="md:hidden">
                    <p className="mb-m text-body-m font-medium">{t("history")}</p>
                    <SentDocumentsList sent={data.sent} formatDate={formatDate} />
                  </div>
                ) : null}
              </div>
            )}
          </DialogPanel>
          <DialogFooter>
            <Button
              type="button"
              data-dismiss
              variant="outline"
              className="min-h-11 sm:min-h-9"
              onClick={() => onOpenChange(false)}
            >
              {ready ? tCommon("cancel") : tCommon("close")}
            </Button>
            {ready ? (
              <Button
                type="submit"
                className="min-h-11 sm:min-h-9"
                disabled={keys.size === 0}
                isPending={send.isPending}
              >
                {t("submit")}
              </Button>
            ) : null}
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
};

/** Without a mailbox: which documents, then the phone's share sheet. */
const ShareChoice = ({
  data,
  preselected,
}: Pick<SendDocumentsDialogProps, "data" | "preselected">) => {
  const t = useTranslations("dashboard.reservations.documentEmail");
  const label = useDocumentLabel();
  const [keys, setKeys] = useState<readonly string[]>(
    preselected.length > 0 ? preselected : data.documents.map(({ key }) => key),
  );
  if (data.documents.length === 0) {
    return <p className="text-body-m text-muted-foreground">{t("none")}</p>;
  }
  return (
    <div className="flex flex-col gap-l">
      <div>
        {data.documents.map((document) => (
          <Label
            key={document.key}
            className="flex min-h-11 cursor-pointer items-center gap-m font-regular"
          >
            <Checkbox
              checked={keys.includes(document.key)}
              onCheckedChange={(checked) =>
                setKeys(
                  checked ? [...keys, document.key] : keys.filter((key) => key !== document.key),
                )
              }
            />
            {label(document)}
          </Label>
        ))}
      </div>
      <ShareDocuments documents={data.documents.filter(({ key }) => keys.includes(key))} />
    </div>
  );
};
