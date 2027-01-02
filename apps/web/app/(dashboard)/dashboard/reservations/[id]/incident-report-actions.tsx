"use client";

import { useTranslations } from "next-intl";

import type { ReservationIncident } from "@louez/api/services/reservation-incidents";

import { DocumentActions } from "./document-actions";
import type { DocumentEmails } from "./use-document-emails";

interface IncidentReportActionsProps {
  incident: ReservationIncident;
  documentEmails: DocumentEmails;
  disabled?: boolean;
}

/** The buttons of a problem's report. It never goes out by itself: a member sends it. */
export const IncidentReportActions = ({
  incident,
  documentEmails: { data, openSend },
  disabled,
}: IncidentReportActionsProps) => {
  const t = useTranslations("dashboard.reservations");
  const key = `incident_report:${incident.id}`;
  const href = `/api/incidents/${incident.id}/report`;
  const canSend = openSend && data?.documents.some((document) => document.key === key);
  const download = () => window.open(href, "_blank");

  return (
    <DocumentActions
      dataAttr={canSend ? "incident-send" : "incident-download"}
      name={`${t("documentEmail.types.incident_report")} ${incident.itemName}`}
      onMain={canSend ? () => openSend([key]) : download}
      print={{ key, href }}
      more={
        canSend
          ? [{ id: "incident-download", label: t("invoiceDocuments.download"), onSelect: download }]
          : []
      }
      disabled={disabled}
    >
      {canSend
        ? t(data?.canSend ? "documentEmail.sendByEmail" : "documentEmail.share")
        : t("invoiceDocuments.download")}
    </DocumentActions>
  );
};
