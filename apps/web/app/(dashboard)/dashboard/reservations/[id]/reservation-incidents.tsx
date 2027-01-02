"use client";

import { useState } from "react";

import { useRouter } from "next/navigation";

import { useMutation } from "@tanstack/react-query";
import { TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";

import type { ReservationIncident } from "@louez/api/services/reservation-incidents";
import {
  Button,
  Dialog,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
  Input,
  toastManager,
} from "@louez/ui";
import { Field, FieldControl, FieldLabel } from "@louez/ui/components/field";
import { formatCurrency } from "@louez/utils";

import { useFormatLocale } from "@/hooks/use-format-locale";
import { apiErrorText } from "@/lib/orpc/errors";
import { incidentsMutations } from "@/lib/queries/incidents.queries";
import { formatStoreDate } from "@/lib/utils/store-date";

import { IncidentReportActions } from "./incident-report-actions";
import type { DocumentEmails } from "./use-document-emails";

interface ReservationIncidentsProps {
  incidents: ReservationIncident[];
  currency: string;
  timezone?: string;
  canWrite: boolean;
  documentEmails: DocumentEmails;
}

/** The reservation's problems: what is still open on each, then the closed ones, a line each. */
export function ReservationIncidents({
  incidents,
  currency,
  timezone,
  canWrite,
  documentEmails,
}: ReservationIncidentsProps) {
  const t = useTranslations("dashboard.reservations.incident");
  const tErrors = useTranslations("errors");
  const { intl } = useFormatLocale();
  const router = useRouter();
  const [police, setPolice] = useState<ReservationIncident | null>(null);
  const onError = (error: unknown) =>
    toastManager.add({ title: apiErrorText(error, tErrors), type: "error" });
  const onSuccess = () => {
    setPolice(null);
    router.refresh();
  };
  const update = useMutation({ ...incidentsMutations.update(), onError, onSuccess });
  const release = useMutation({ ...incidentsMutations.release(), onError, onSuccess });
  const isPending = update.isPending || release.isPending;

  const day = (date: Date) => formatStoreDate(date, timezone, "MEDIUM_DATE", intl);
  const open = incidents.filter(({ closedAt }) => !closedAt);
  const closed = incidents.filter(({ closedAt }) => closedAt);

  return (
    <div className="grid gap-l">
      {open.map((incident) => {
        const withPolice = incident.kind === "theft" || incident.kind === "accident";
        const isBlocked = incident.blockKind !== null && !incident.releasedAt;
        return (
          <section
            key={incident.id}
            aria-label={t(`reported.${incident.kind}`)}
            className="corner-m edge-s border-destructive p-l"
          >
            <h2 className="flex items-center gap-m text-body-l font-semibold text-destructive">
              <TriangleAlert aria-hidden className="size-5 shrink-0" />
              {t(`reported.${incident.kind}`)}
            </h2>
            <p className="mt-xs text-body-m break-words">
              {incident.itemName}, {day(incident.occurredAt)},{" "}
              {formatStoreDate(incident.occurredAt, timezone, "TIME_ONLY", intl)}
            </p>
            <ul className="mt-m divide-y divide-border edge-t-s">
              {withPolice ? (
                <Line
                  label={t("policeReference")}
                  isOpen={!incident.policeReference}
                  value={incident.policeReference ?? t("stillMissing")}
                  action={
                    canWrite ? (
                      <Button variant="outline" touch onClick={() => setPolice(incident)}>
                        {incident.policeReference ? t("change") : t("complete")}
                      </Button>
                    ) : null
                  }
                />
              ) : null}
              <Line
                label={t("rent")}
                value={[
                  t(`rentDecisions.${incident.rentDecision}`),
                  incident.rentReduction
                    ? t("rentBack", {
                        amount: formatCurrency(Number(incident.rentReduction), currency, intl),
                      })
                    : null,
                ]
                  .filter(Boolean)
                  .join(", ")}
              />
              {incident.depositDecision === "held" ? (
                <Line label={t("depositTitle")} value={t("depositDecisions.held")} />
              ) : null}
              {incident.blockKind ? (
                <Line
                  label={t("offer")}
                  value={
                    isBlocked ? t("blockedSince", { date: day(incident.createdAt) }) : t("released")
                  }
                  action={
                    isBlocked && canWrite ? (
                      <Button
                        variant="outline"
                        touch
                        disabled={isPending}
                        onClick={() => release.mutate({ incidentId: incident.id })}
                      >
                        {t("release")}
                      </Button>
                    ) : null
                  }
                />
              ) : null}
            </ul>
            <div className="mt-m flex flex-wrap items-center justify-between gap-m">
              <IncidentReportActions incident={incident} documentEmails={documentEmails} />
              {canWrite ? (
                <Button
                  touch
                  className="max-sm:w-full"
                  disabled={isPending}
                  onClick={() => update.mutate({ incidentId: incident.id, isClosed: true })}
                >
                  {t("close")}
                </Button>
              ) : null}
            </div>
          </section>
        );
      })}

      {closed.length > 0 ? (
        <ul className="divide-y divide-border edge-y-s">
          {closed.map((incident) => (
            <Line
              key={incident.id}
              label={`${t(`kinds.${incident.kind}`)}: ${incident.itemName}`}
              value={[
                t("closedOn", { date: day(incident.closedAt ?? incident.updatedAt) }),
                incident.blockKind && !incident.releasedAt ? t("stillBlocked") : null,
              ]
                .filter(Boolean)
                .join(", ")}
              action={
                <span className="flex flex-wrap justify-end gap-s">
                  {canWrite ? (
                    <Button
                      variant="ghost"
                      touch
                      disabled={isPending}
                      onClick={() => update.mutate({ incidentId: incident.id, isClosed: false })}
                    >
                      {t("reopen")}
                    </Button>
                  ) : null}
                </span>
              }
            />
          ))}
        </ul>
      ) : null}

      {police ? (
        <PoliceDialog
          incident={police}
          isPending={update.isPending}
          onSave={(values) => update.mutate({ incidentId: police.id, ...values })}
          onClose={() => setPolice(null)}
        />
      ) : null}
    </div>
  );
}

const Line = ({
  label,
  value,
  isOpen = false,
  action,
}: {
  label: string;
  value: string;
  isOpen?: boolean;
  action?: React.ReactNode;
}) => (
  <li className="flex min-h-14 items-center justify-between gap-l py-s">
    <span className="min-w-0">
      <span className="block text-body-m break-words">{label}</span>
      <span
        className={
          isOpen
            ? "block text-body-s text-destructive"
            : "block text-body-s break-words text-muted-foreground"
        }
      >
        {value}
      </span>
    </span>
    {action}
  </li>
);

function PoliceDialog({
  incident,
  isPending,
  onSave,
  onClose,
}: {
  incident: ReservationIncident;
  isPending: boolean;
  onSave: (values: { policeReference: string; policeStation: string }) => void;
  onClose: () => void;
}) {
  const t = useTranslations("dashboard.reservations.incident");
  const tCommon = useTranslations("common");
  const [values, setValues] = useState({
    policeReference: incident.policeReference ?? "",
    policeStation: incident.policeStation ?? "",
  });
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogPopup>
        <DialogHeader>
          <DialogTitle>{t("police")}</DialogTitle>
        </DialogHeader>
        <DialogPanel className="grid gap-xl">
          {(["policeReference", "policeStation"] as const).map((name) => (
            <Field key={name} className="grid gap-m">
              <FieldLabel>{t(name)}</FieldLabel>
              <FieldControl
                render={
                  <Input
                    value={values[name]}
                    maxLength={name === "policeReference" ? 100 : 255}
                    onChange={(event) =>
                      setValues((old) => ({ ...old, [name]: event.target.value }))
                    }
                  />
                }
              />
            </Field>
          ))}
        </DialogPanel>
        <DialogFooter>
          <Button variant="outline" touch onClick={onClose}>
            {tCommon("cancel")}
          </Button>
          <Button touch isPending={isPending} onClick={() => onSave(values)}>
            {tCommon("save")}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
