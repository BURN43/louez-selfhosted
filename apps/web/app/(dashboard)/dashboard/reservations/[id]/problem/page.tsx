import { notFound, redirect } from "next/navigation";

import { and, eq } from "drizzle-orm";
import { getTranslations } from "next-intl/server";

import { readInspectionDeposit } from "@louez/api/services/inspections";
import { listIncidentLines, listLaterBookings } from "@louez/api/services/reservation-incidents";
import { customers, db, reservations } from "@louez/db";

import { DashboardBreadcrumbLabel } from "@/components/dashboard/dashboard-breadcrumbs-context";
import { getCurrentStore } from "@/lib/store-context";

import { IncidentForm } from "./incident-form";

// TODO: Cache Components adoption. Refactor this route so this opt-out can be removed.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

/** Reports a problem with an item of the reservation: a theft, a loss, a defect, an accident. */
export default async function IncidentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const store = await getCurrentStore();
  if (!store) redirect("/login");

  const [[reservation], lines, deposit, t] = await Promise.all([
    db
      .select({
        number: reservations.number,
        status: reservations.status,
        startDate: reservations.startDate,
        endDate: reservations.endDate,
        firstName: customers.firstName,
        lastName: customers.lastName,
      })
      .from(reservations)
      .leftJoin(customers, eq(customers.id, reservations.customerId))
      .where(and(eq(reservations.id, id), eq(reservations.storeId, store.id)))
      .limit(1),
    listIncidentLines(store.id, id),
    readInspectionDeposit(store.id, id),
    getTranslations("dashboard.reservations.incident"),
  ]);
  if (!reservation) notFound();
  if (!["ongoing", "completed"].includes(reservation.status) || lines.length === 0) {
    redirect(`/dashboard/reservations/${id}`);
  }
  const laterBookings = await Promise.all(
    lines.map((line) => listLaterBookings(store.id, id, line)),
  );

  return (
    <>
      <DashboardBreadcrumbLabel
        pathname={`/dashboard/reservations/${id}`}
        label={`#${reservation.number}`}
      />
      <DashboardBreadcrumbLabel label={t("report")} />
      <IncidentForm
        reservationId={id}
        customerName={[reservation.firstName, reservation.lastName].filter(Boolean).join(" ")}
        startDate={reservation.startDate}
        endDate={reservation.endDate}
        lines={lines.map((line, index) => ({ ...line, laterBookings: laterBookings[index] ?? [] }))}
        deposit={deposit ? Number(deposit.deposit) : 0}
      />
    </>
  );
}
