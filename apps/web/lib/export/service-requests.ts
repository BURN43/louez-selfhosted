import { and, between, desc, eq } from "drizzle-orm";

import { shownServiceRequestNumber } from "@louez/api/services/service-requests";
import { db, serviceRequests } from "@louez/db";

import type { ExportData } from "./queries";
import type { ExportParams } from "./types";

const HEADERS = [
  "Request #",
  "Status",
  "Services",
  "Description",
  "Urgency",
  "Wished Date",
  "Name",
  "Phone",
  "Email",
  "Postal Code",
  "City",
  "Street",
  "Notes",
  "Created At",
];

/** The requests for an offer received in the period; their photos stay in the dashboard. */
export async function queryServiceRequestsExport(
  storeId: string,
  { startDate, endDate }: ExportParams,
): Promise<ExportData> {
  const rows = await db
    .select({
      number: serviceRequests.number,
      status: serviceRequests.status,
      services: serviceRequests.services,
      message: serviceRequests.message,
      urgency: serviceRequests.urgency,
      wishedDate: serviceRequests.wishedDate,
      name: serviceRequests.name,
      phone: serviceRequests.phone,
      email: serviceRequests.email,
      postalCode: serviceRequests.postalCode,
      city: serviceRequests.city,
      street: serviceRequests.street,
      note: serviceRequests.note,
      createdAt: serviceRequests.createdAt,
    })
    .from(serviceRequests)
    .where(
      and(
        eq(serviceRequests.storeId, storeId),
        startDate && endDate ? between(serviceRequests.createdAt, startDate, endDate) : undefined,
      ),
    )
    .orderBy(desc(serviceRequests.createdAt));
  const json = rows.map((row) => ({
    ...row,
    number: shownServiceRequestNumber(row.number),
    services: row.services.map(({ name }) => name).join(", "),
  }));
  return {
    headers: HEADERS,
    rows: json.map((row) =>
      Object.values(row).map((value) =>
        value instanceof Date ? value.toISOString() : (value ?? ""),
      ),
    ),
    json,
  };
}
