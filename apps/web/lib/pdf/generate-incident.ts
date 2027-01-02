import {
  customers,
  db,
  inspectionItems,
  inspections,
  reservationIncidents,
  reservations,
  stores,
} from "@louez/db";
import { renderToBuffer } from "@react-pdf/renderer";
import { and, desc, eq, isNull, or } from "drizzle-orm";
import { getTranslations } from "next-intl/server";

import type { Locale } from "@/i18n/config";
import { reservationCurrency } from "@/lib/reservations/payment-billing-facts";
import { formatStoreDate } from "@/lib/utils/store-date";

import { readInspectionDeposit } from "@louez/api/services/inspections";

import { readStoredImageForPdf } from "./image-utils";
import { factLabel } from "./letter";
import { IncidentReportDocument, type IncidentReportRow } from "./incident-report";
import { type InspectionPointValue, readInspectionContent } from "./inspection-content";
import { letterRecipient, readLetterhead } from "./letterhead";

/** A problem's report as it stands, to print for the police or the insurer. Kept nowhere. */
export async function renderIncidentReportPdf(
  storeId: string,
  incidentId: string,
  locale: Locale,
): Promise<{ buffer: Buffer; fileName: string } | null> {
  const [row] = await db
    .select({
      incident: reservationIncidents,
      number: reservations.number,
      currency: reservations.currency,
      customer: {
        firstName: customers.firstName,
        lastName: customers.lastName,
        address: customers.address,
        postalCode: customers.postalCode,
        city: customers.city,
        phone: customers.phone,
      },
      store: stores,
    })
    .from(reservationIncidents)
    .innerJoin(reservations, eq(reservations.id, reservationIncidents.reservationId))
    .innerJoin(stores, eq(stores.id, reservationIncidents.storeId))
    .leftJoin(customers, eq(customers.id, reservations.customerId))
    .where(and(eq(reservationIncidents.id, incidentId), eq(reservationIncidents.storeId, storeId)))
    .limit(1);
  if (!row) return null;
  const { incident, store, customer } = row;
  const [t, tPoints, tFooter, letterhead, deposit, [departureItem]] = await Promise.all([
    getTranslations({ locale, namespace: "dashboard.reservations.incident" }),
    getTranslations({ locale, namespace: "dashboard.settings.inspection" }),
    getTranslations({ locale, namespace: "contract.footer" }),
    readLetterhead(storeId, locale),
    readInspectionDeposit(storeId, incident.reservationId),
    db
      .select({ id: inspectionItems.id, inspectionId: inspectionItems.inspectionId })
      .from(inspectionItems)
      .innerJoin(inspections, eq(inspections.id, inspectionItems.inspectionId))
      .where(
        and(
          eq(inspections.reservationId, incident.reservationId),
          eq(inspections.type, "departure"),
          eq(inspectionItems.reservationItemId, incident.reservationItemId),
          // The unit may have been named with the problem only.
          incident.productUnitId
            ? or(
                eq(inspectionItems.productUnitId, incident.productUnitId),
                isNull(inspectionItems.productUnitId),
              )
            : isNull(inspectionItems.productUnitId),
        ),
      )
      .orderBy(desc(inspectionItems.productUnitId))
      .limit(1),
  ]);
  const departureReport = departureItem
    ? await readInspectionContent(db, departureItem.inspectionId)
    : null;
  const departure = departureReport?.items.find(({ id }) => id === departureItem?.id);

  const timezone = store.settings?.timezone;
  const date = (value: Date, preset: "MEDIUM_DATE" | "TIME_ONLY" = "MEDIUM_DATE") =>
    formatStoreDate(value, timezone, preset, locale);
  const money = (amount: string) =>
    new Intl.NumberFormat(locale, {
      style: "currency",
      currency: reservationCurrency(row.currency, store.settings),
    }).format(Number(amount));
  const pointText = (value: InspectionPointValue | null) =>
    !value
      ? null
      : value.type === "checkbox"
        ? value.checked
          ? ""
          : null
        : [value.number ?? value.text, value.unit].filter(Boolean).join(" ") || null;

  const isPoliceMatter = incident.kind === "theft" || incident.kind === "accident";
  const facts: IncidentReportRow[] = [
    {
      label: t(incident.kind === "accident" ? "day" : "noticedDay"),
      value: `${date(incident.occurredAt)}, ${date(incident.occurredAt, "TIME_ONLY")}`,
    },
    { label: t("place"), value: incident.place },
    ...(incident.isWholeItem === null
      ? []
      : [{ label: t("extent"), value: t(`extents.${incident.isWholeItem ? "whole" : "part"}`) }]),
    ...(incident.usability
      ? [{ label: t("usability"), value: t(`usabilities.${incident.usability}`) }]
      : []),
    { label: t(`descriptions.${incident.kind}`), value: incident.description },
    ...(incident.othersInvolved
      ? [{ label: t("othersInvolved"), value: incident.othersInvolved }]
      : []),
    ...(isPoliceMatter
      ? [
          { label: t("policeStation"), value: incident.policeStation },
          { label: t("policeReference"), value: incident.policeReference },
        ]
      : []),
  ];
  const amounts: IncidentReportRow[] = [
    {
      label: t("rent"),
      value: [
        t(`rentDecisions.${incident.rentDecision}`),
        incident.rentReduction ? t("rentBack", { amount: money(incident.rentReduction) }) : null,
      ]
        .filter(Boolean)
        .join(", "),
    },
    ...(deposit
      ? [
          {
            label: t("depositTitle"),
            value: `${money(deposit.deposit)}, ${t(`depositDecisions.${incident.depositDecision}`)}`,
          },
        ]
      : []),
  ];
  const readPhotos = async (keys: string[], caption: string) => {
    const sources = await Promise.all(
      keys.map((key) => readStoredImageForPdf(key, `${storeId}/inspections`, "photo")),
    );
    return sources.flatMap((src) => (src ? [{ src, caption }] : []));
  };

  const buffer = await renderToBuffer(
    IncidentReportDocument({
      locale,
      letterhead,
      title: t("reportTitle", { kind: t(`kinds.${incident.kind}`) }),
      recipient: customer
        ? [...letterRecipient(customer), ...(customer.phone ? [customer.phone] : [])]
        : [],
      facts: [
        { label: factLabel(t.raw("bookingNumber")), value: row.number },
        { label: factLabel(t.raw("createdOn")), value: date(new Date()) },
        { label: t("itemTitle"), value: incident.itemName },
        ...(departureReport
          ? [
              {
                label: factLabel(t.raw("handedOver")),
                value: date(departureReport.inspection.createdAt),
              },
            ]
          : []),
      ],
      sections: [
        { title: t("details"), rows: facts },
        ...(departure
          ? [
              {
                title: t("stateAtPickup"),
                rows: [
                  {
                    label: t("state"),
                    value: [
                      tPoints(
                        `conditions.${departure.condition === "damaged" ? "damage" : departure.condition === "fair" ? "wear" : "good"}`,
                      ),
                      departure.notes,
                    ]
                      .filter(Boolean)
                      .join(", "),
                  },
                  ...departure.points.flatMap((point) => {
                    const text = pointText(point.value);
                    return text === null
                      ? []
                      : [{ label: point.name, value: text || tPoints("points.yes") }];
                  }),
                ],
              },
            ]
          : []),
        { title: t("rentAndDeposit"), rows: amounts },
      ],
      photos: [
        ...(await readPhotos(
          incident.photos.map(({ key }) => key),
          `${t(`kinds.${incident.kind}`)}, ${date(incident.occurredAt)}`,
        )),
        ...(departure && departureReport
          ? await readPhotos(
              departure.photos.slice(0, 6).map(({ photoKey }) => photoKey),
              t("handedOver", { date: date(departureReport.inspection.createdAt) }),
            )
          : []),
      ],
      pageLabel: (page, total) => tFooter("page", { page, total }),
      texts: {
        empty: t("toAdd"),
        note: t("reportNote"),
        photos: t("photos"),
        landlord: t("landlord"),
        customer: t("customer"),
        signHere: t("signHere"),
      },
    }),
  );
  return { buffer, fileName: `incident-${row.number}.pdf` };
}
