"use client";

import { type FormEvent, useId, useRef, useState } from "react";

import Link from "next/link";
import type { ReservationDocuments } from "@louez/api/contracts/reservation-documents";
import { printOfDocument, type ReservationDocumentType } from "@louez/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlert, CircleCheck, Download, Printer } from "lucide-react";
import { nanoid } from "nanoid";
import { useTranslations } from "next-intl";

import { Button, Input, Label, Spinner, toastManager } from "@louez/ui";

import { apiErrorText } from "@/lib/orpc/errors";
import { orpc } from "@/lib/orpc/react";

import { usePrint } from "./printing/print-button";
import { ShareDocuments, useDocumentLabel } from "./share-documents";

interface DocumentDeliveryProps {
  reservationId: string;
  /** What was just finished; every finished document without it. */
  types?: readonly ReservationDocumentType[];
}

const WATCH_MS = 3000;

/**
 * For the screen that closes a hand-over or a return: where the finished
 * documents went, the address to correct, and sending again. Without a
 * mailbox it offers the phone's share sheet and promises nothing.
 */
export const DocumentDelivery = ({ reservationId, types }: DocumentDeliveryProps) => {
  const t = useTranslations("dashboard.reservations.documentEmail");
  const label = useDocumentLabel();
  const { data } = useQuery({
    ...orpc.dashboard.reservationDocuments.list.queryOptions({ input: { reservationId } }),
    refetchInterval: ({ state }) =>
      state.data?.isWaiting || state.data?.sent[0]?.status === "sending" ? WATCH_MS : false,
  });
  if (!data) return <Spinner className="mx-auto size-5 text-muted-foreground" />;

  const documents = data.documents.filter(
    ({ key, finishedAt }) =>
      finishedAt !== null && (!types || types.some((type) => key.startsWith(`${type}:`))),
  );
  if (documents.length === 0) return null;
  const last = data.sent.find((email) =>
    email.documents.some(({ key }) => documents.some((document) => document.key === key)),
  );

  return (
    <div className="flex flex-col gap-l">
      <ul className="flex flex-col">
        {documents.map((document) => (
          <li
            key={document.key}
            className="flex min-h-11 items-center justify-between gap-m edge-b-s py-xs last:edge-none"
          >
            <span className="min-w-0 truncate text-body-m">{label(document)}</span>
            <span className="flex shrink-0">
              <PrintIcon document={document} />
              <Button
                variant="ghost"
                size="icon"
                className="max-md:size-11"
                aria-label={t("downloadNamed", { document: label(document) })}
                render={<a href={document.href} download={`${label(document)}.pdf`} />}
              >
                <Download aria-hidden />
              </Button>
            </span>
          </li>
        ))}
      </ul>
      {data.canSend ? (
        <Delivery
          // Another state is another form: its address starts from that e-mail.
          key={last ? `${last.id}:${last.status}` : "none"}
          reservationId={reservationId}
          keys={documents.map(({ key }) => key)}
          customerEmail={data.to}
          customerId={data.customerId}
          last={last}
          isWaiting={data.isWaiting}
        />
      ) : (
        <ShareDocuments documents={documents} />
      )}
    </div>
  );
};

const PrintIcon = ({ document }: { document: ReservationDocuments["documents"][number] }) => {
  const t = useTranslations("dashboard.reservations.documentEmail");
  const label = useDocumentLabel();
  const { documentType, id } = printOfDocument(document.key);
  const { print, isPending } = usePrint({
    documentType,
    ids: [id],
    browser: `${document.href}?inline`,
  });
  return (
    <Button
      variant="ghost"
      size="icon"
      className="max-md:size-11"
      aria-label={t("printNamed", { document: label(document) })}
      isPending={isPending}
      onClick={print}
    >
      <Printer aria-hidden />
    </Button>
  );
};

interface DeliveryProps {
  reservationId: string;
  keys: string[];
  /** Empty for a customer without an address. */
  customerEmail: string;
  customerId: string;
  last: ReservationDocuments["sent"][number] | undefined;
  isWaiting: boolean;
}

const Delivery = ({
  reservationId,
  keys,
  customerEmail,
  customerId,
  last,
  isWaiting,
}: DeliveryProps) => {
  const t = useTranslations("dashboard.reservations.documentEmail");
  const tErrors = useTranslations("errors");
  const queryClient = useQueryClient();
  const id = useId();
  const [to, setTo] = useState(last?.to ?? customerEmail);
  const [isCorrecting, setIsCorrecting] = useState(false);
  // One id per try: pressed twice, it still goes out once.
  const sendId = useRef(nanoid());
  const isSending = useRef(false);
  const send = useMutation(
    orpc.dashboard.reservationDocuments.send.mutationOptions({
      onSettled: () => {
        isSending.current = false;
        sendId.current = nanoid();
        return queryClient.invalidateQueries({
          queryKey: orpc.dashboard.reservationDocuments.list.key(),
        });
      },
      onError: (error) =>
        toastManager.add({
          title: apiErrorText(error, tErrors, "documentEmail.failed"),
          type: "error",
        }),
    }),
  );

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (isSending.current) return;
    isSending.current = true;
    send.mutate({
      sendId: sendId.current,
      reservationId,
      documents: keys,
      to: to.trim(),
      message: "",
    });
  };

  const isUnderway =
    last?.status === "sending" || (isWaiting && last === undefined && customerEmail !== "");
  if (isUnderway) {
    return (
      <p role="status" className="flex items-center gap-m text-body-m [overflow-wrap:anywhere]">
        <Spinner className="size-4 shrink-0" />
        {t("sendingTo", { email: last?.to ?? customerEmail })}
      </p>
    );
  }

  const isSent = last?.status === "sent";
  return (
    <div className="flex flex-col gap-m">
      {last ? (
        <p
          role="status"
          className="flex items-start gap-m text-body-m font-medium [overflow-wrap:anywhere]"
        >
          {isSent ? (
            <CircleCheck className="mt-px size-5 shrink-0 text-success" aria-hidden />
          ) : (
            <CircleAlert className="mt-px size-5 shrink-0 text-destructive" aria-hidden />
          )}
          {t(isSent ? "sentTo" : "notSentTo", { email: last.to })}
        </p>
      ) : null}
      {isSent && last.to !== customerEmail ? (
        // Later e-mails go to the address kept with the customer.
        <Link
          href={`/dashboard/customers/${customerId}`}
          className="inline-flex min-h-11 items-center self-start text-body-s text-muted-foreground underline underline-offset-4"
        >
          {t("changeCustomerAddress")}
        </Link>
      ) : null}
      {isSent && !isCorrecting ? (
        <Button
          variant="outline"
          className="min-h-11 self-start"
          onClick={() => setIsCorrecting(true)}
        >
          {t("correct")}
        </Button>
      ) : (
        <form className="flex flex-col gap-m" onSubmit={handleSubmit}>
          <Label htmlFor={`${id}-to`}>{t(last || customerEmail ? "to" : "missingAddress")}</Label>
          <div className="flex flex-col gap-m sm:flex-row">
            <Input
              id={`${id}-to`}
              required
              type="email"
              inputMode="email"
              autoComplete="off"
              maxLength={255}
              className="flex-1"
              value={to}
              onChange={(event) => setTo(event.target.value)}
            />
            <Button type="submit" className="min-h-11 sm:min-h-9" isPending={send.isPending}>
              {t(last ? "sendAgain" : "sendByEmail")}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
};
