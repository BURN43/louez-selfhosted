import { TriangleAlert } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";

import { getReservationUnitRecords, unitChecksEndingBefore } from "@louez/api/services";
import { Alert, AlertDescription, AlertTitle } from "@louez/ui";

const OPEN_STATUSES = ["quote", "pending", "confirmed", "ongoing"];

interface ReservationUnitChecksProps {
  storeId: string;
  reservationId: string;
  status: string;
  /** The rental's last day on the store's calendar, `YYYY-MM-DD`. */
  lastDay: string;
}

/** Warns when a unit's test or inspection runs out before the rental ends. */
export const ReservationUnitChecks = async ({
  storeId,
  reservationId,
  status,
  lastDay,
}: ReservationUnitChecksProps) => {
  if (!OPEN_STATUSES.includes(status)) return null;
  const checks = unitChecksEndingBefore(
    await getReservationUnitRecords({ storeId, reservationId }),
    lastDay,
  );
  if (checks.length === 0) return null;
  const [t, format] = await Promise.all([getTranslations("assets"), getFormatter()]);

  return (
    <Alert variant="warning" className="mt-xl">
      <TriangleAlert />
      <AlertTitle>{t("beforeEnd.title")}</AlertTitle>
      <AlertDescription>
        <ul>
          {checks.map(({ unitId, label, productName, kind, until }) => (
            <li key={`${unitId}:${kind}`}>
              <Link
                href={`/dashboard/products/units/${unitId}`}
                className="inline-flex min-h-11 items-center underline underline-offset-4 sm:min-h-0"
              >
                {label} {productName}
              </Link>
              {": "}
              {t("beforeEnd.line", {
                check: t(`checks.${kind}`),
                date: format.dateTime(new Date(until), { dateStyle: "medium", timeZone: "UTC" }),
              })}
            </li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  );
};
