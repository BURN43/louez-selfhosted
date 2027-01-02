"use client";

import { useLocale, useTranslations } from "next-intl";

import type { ListedServiceRequest } from "@louez/api/contracts/service-requests";

/** When a request came, on the store's clock, and when the work is wished for. */
export const useRequestDates = (timezone: string) => {
  const t = useTranslations("dashboard.serviceRequests");
  const locale = useLocale();
  const received = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: timezone,
  });
  // A calendar day, not an instant: read and written in UTC.
  const day = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });

  return {
    receivedAt: (request: Pick<ListedServiceRequest, "createdAt">) =>
      received.format(request.createdAt),
    wishedFor: (request: Pick<ListedServiceRequest, "urgency" | "wishedDate">) =>
      request.wishedDate
        ? t("urgencies.date", { day: day.format(new Date(request.wishedDate)) })
        : t(`urgencies.${request.urgency === "soon" ? "soon" : "flexible"}`),
  };
};
