import { getFormatter, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { listOpenDefects } from "@louez/api/services/item-defects";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle } from "@louez/ui";
import {
  PageHeader,
  PageHeaderActions,
  PageHeaderContent,
  PageHeaderDescription,
  PageHeaderTitle,
} from "@louez/ui/components/page-header";
import { hasPermission, meterUnitOf, toStoreDate, unitFieldsOf } from "@louez/utils";

import { DashboardBreadcrumbLabel } from "@/components/dashboard/dashboard-breadcrumbs-context";
import { ItemDefectsCard } from "@/components/dashboard/defects/item-defects-card";
import { UnitCheckBadges } from "@/components/dashboard/unit-check-badges";
import { getRequestFormatLocale } from "@/lib/i18n/format-locale.server";
import { getCurrentStore } from "@/lib/store-context";
import { formatStoreDate } from "@/lib/utils/store-date";

import { getUnit, getUnitBookings } from "../queries";
import { UnitPageActions } from "./unit-page-actions";

// Reads the session and the active store: request-bound, like every dashboard page.
export const instant = false;

interface UnitPageProps {
  params: Promise<{ unitId: string }>;
}

export const generateMetadata = async ({ params }: UnitPageProps) => {
  const [store, { unitId }] = await Promise.all([getCurrentStore(), params]);
  const unit = store ? await getUnit(store.id, unitId) : null;
  return { title: unit ? (unit.assetNumber ?? unit.identifier) : undefined };
};

/**
 * One unit, where its label's QR code lands: what it is, where it stands, its
 * papers, and the rental it is out on or goes out on next.
 */
const UnitPage = async ({ params }: UnitPageProps) => {
  const [store, { unitId }] = await Promise.all([getCurrentStore(), params]);
  if (!store) redirect("/onboarding");
  const unit = await getUnit(store.id, unitId);
  if (!unit) notFound();

  const [t, tInventory, tNotes, format, { intl: formatLocale }, bookings, openDefects] =
    await Promise.all([
      getTranslations("assets"),
      getTranslations("dashboard.products.detail.inventory"),
      getTranslations("dashboard.inventory.editDialog"),
      getFormatter(),
      getRequestFormatLocale(),
      getUnitBookings(store.id, unit.id),
      listOpenDefects(store.id, [unit.productId]),
    ]);
  const defects = openDefects.filter(({ productUnitId }) => productUnitId === unit.id);
  const timezone = store.settings?.timezone;
  const today = toStoreDate(new Date(), timezone);
  const label = unit.assetNumber ?? unit.identifier;
  const details = [
    { label: t("storageLocation"), value: unit.storageLocation },
    ...(unit.identifier === unit.assetNumber
      ? []
      : [{ label: t("stock.ownName"), value: unit.identifier }]),
    ...unitFieldsOf(unit.assetType).map((field) => {
      const value = unit[field];
      return {
        label: t(
          field === "meterReading"
            ? `record.meter_${meterUnitOf(unit.assetType)}`
            : `record.${field}`,
        ),
        value:
          value && (field === "huUntil" || field === "inspectionUntil")
            ? format.dateTime(new Date(value), { dateStyle: "medium", timeZone: "UTC" })
            : value,
      };
    }),
    ...(unit.notes ? [{ label: tNotes("notes"), value: unit.notes }] : []),
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-xl">
      <DashboardBreadcrumbLabel label={label} />
      <PageHeader className="max-sm:flex-col max-sm:items-stretch">
        <PageHeaderContent>
          <PageHeaderTitle>{label}</PageHeaderTitle>
          <PageHeaderDescription>
            <Link
              href={`/dashboard/products/${unit.productId}`}
              className="inline-flex min-h-11 items-center underline underline-offset-4 sm:min-h-0"
            >
              {unit.productName}
            </Link>
          </PageHeaderDescription>
        </PageHeaderContent>
        <PageHeaderActions>
          <UnitPageActions unit={unit} canWrite={hasPermission(store.role, "write")} />
        </PageHeaderActions>
      </PageHeader>
      <div className="flex flex-wrap gap-s empty:hidden">
        {unit.lifecycleStatus === "retired" ? (
          <Badge variant="expired">{tInventory("retired")}</Badge>
        ) : (
          <UnitCheckBadges unit={unit} today={today} />
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("bookings")}</CardTitle>
        </CardHeader>
        <CardContent>
          {bookings.length > 0 ? (
            <ul className="divide-y">
              {bookings.map((booking) => (
                <li
                  key={booking.id}
                  className="flex flex-col gap-m py-l first:pt-zero last:pb-zero sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-s text-body-m font-medium">
                      #{booking.number}
                      <Badge variant={booking.status === "ongoing" ? "progress" : "success"}>
                        {t(booking.status === "ongoing" ? "outNow" : "next")}
                      </Badge>
                    </p>
                    <p className="truncate text-body-m">
                      {[booking.firstName, booking.lastName].filter(Boolean).join(" ")}
                    </p>
                    <p className="text-muted-foreground text-body-s">
                      {formatStoreDate(booking.startDate, timezone, "DATE_AT_TIME", formatLocale)}
                      {" – "}
                      {formatStoreDate(booking.endDate, timezone, "DATE_AT_TIME", formatLocale)}
                    </p>
                  </div>
                  <Button
                    size="lg"
                    variant={booking.status === "ongoing" ? "default" : "outline"}
                    className="max-sm:h-11"
                    render={<Link href={`/dashboard/reservations/${booking.id}`} />}
                  >
                    {t(booking.status === "ongoing" ? "toReturn" : "toPickup")}
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground text-body-m">{t("noBookings")}</p>
          )}
        </CardContent>
      </Card>

      <ItemDefectsCard
        productId={unit.productId}
        productUnitId={unit.id}
        canWrite={hasPermission(store.role, "write")}
        defects={defects.map(({ id, description, isUnsafe, photo }) => ({
          id,
          description,
          isUnsafe,
          photoUrl: photo?.url ?? null,
        }))}
      />

      <Card>
        <CardHeader>
          <CardTitle>{t("recordTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-l sm:grid-cols-2">
            {details.map((detail) => (
              <div key={detail.label} className="min-w-0">
                <dt className="text-muted-foreground text-body-s">{detail.label}</dt>
                <dd className="text-body-m break-words whitespace-pre-wrap">
                  {detail.value || "–"}
                </dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>
    </div>
  );
};

export default UnitPage;
