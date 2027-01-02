"use client";

import { useTranslations } from "next-intl";

import type { ReservationDocuments } from "@louez/api/contracts/reservation-documents";
import { Button } from "@louez/ui";
import { cn } from "@louez/utils";

interface SentDocumentsListProps {
  sent: ReservationDocuments["sent"];
  /** Where an e-mail about to go out by itself is headed. */
  waitingFor?: string;
  formatDate: (date: Date) => string;
  /** Opens a new send of these documents, offered where one failed. */
  onResend?: (keys: string[]) => void;
  className?: string;
}

/** What was e-mailed to the customer: which documents, when, to whom and by whom. */
export const SentDocumentsList = ({
  sent,
  waitingFor,
  formatDate,
  onResend,
  className,
}: SentDocumentsListProps) => {
  const t = useTranslations("dashboard.reservations.documentEmail");
  return (
    <ul className={cn("flex flex-col gap-m", className)}>
      {waitingFor ? (
        <li role="status" className="text-body-s text-muted-foreground [overflow-wrap:anywhere]">
          {t("sendingTo", { email: waitingFor })}
        </li>
      ) : null}
      {sent.map((email) => (
        <li key={email.id} className="text-body-s text-pretty text-muted-foreground">
          <span className="text-foreground">
            {email.documents
              .map(({ name, number }) => [t(`types.${name}`), number].filter(Boolean).join(" "))
              .join(", ")}
          </span>
          {email.status === "sent" ? null : (
            <span className={cn(email.status === "failed" && "text-destructive")}>
              {" · "}
              {t(`status.${email.status}`)}
            </span>
          )}
          <br />
          <span className="[overflow-wrap:anywhere]">
            {t("historyTo", { date: formatDate(new Date(email.sentAt)), email: email.to })}
            {", "}
            {email.by ? t("historyBy", { name: email.by }) : t("historyAuto")}
          </span>
          {email.status === "failed" && onResend ? (
            <Button
              variant="link"
              size="sm"
              className="flex px-zero pointer-coarse:min-h-11"
              onClick={() => onResend(email.documents.map(({ key }) => key))}
            >
              {t("sendAgain")}
            </Button>
          ) : null}
        </li>
      ))}
    </ul>
  );
};
