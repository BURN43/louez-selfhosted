import { useLocale, useTranslations } from "next-intl";

import type { BusinessHours } from "@louez/types";

import { StorefrontSection } from "@/components/storefront/ui/storefront-section";
import { buildOpeningHoursRows, buildOpeningHoursTabs } from "@/lib/utils/util.opening-hours";

interface HomeServiceProps {
  businessHours?: BusinessHours;
  timezone?: string;
  address?: string | null;
  /** The store also delivers: then "pickup only" would be wrong. */
  hasDelivery: boolean;
  /** Bookings are requests the store answers. */
  isRequest: boolean;
}

const TITLE_CLASS_NAME = "text-[1.1875rem] leading-[1.25] font-heavy lg:text-[1.3125rem]";
const TEXT_CLASS_NAME = "mt-1 text-body-m text-muted-foreground lg:mt-2 lg:max-w-82";

/** What a visitor checks before renting: the hours, where to pick up, what happens next. */
export const HomeService = ({
  businessHours,
  timezone,
  address,
  hasDelivery,
  isRequest,
}: HomeServiceProps) => {
  const t = useTranslations("storefront");
  const locale = useLocale();
  const seasons = businessHours?.enabled
    ? buildOpeningHoursTabs(businessHours, locale, timezone)
    : null;
  const rows =
    seasons?.tabs.find((tab) => tab.id === seasons.defaultTabId)?.rows ??
    buildOpeningHoursRows(businessHours, locale);

  return (
    <StorefrontSection
      tone="muted"
      spacing="none"
      className="py-8 lg:py-12"
      contentClassName="grid gap-6 lg:grid-cols-3"
    >
      {rows.length > 0 ? (
        <div>
          <h2 className={TITLE_CLASS_NAME}>{t("about.hoursTitle")}</h2>
          <dl className="mt-2 lg:max-w-82">
            {rows.map((row) => (
              <div key={row.days} className="flex justify-between gap-l py-[3px] text-body-m">
                <dt className="text-muted-foreground first-letter:uppercase">{row.days}</dt>
                <dd className="flex flex-col items-end font-semibold tabular-nums">
                  {row.isOpen
                    ? row.ranges.map((range) => <span key={range}>{range}</span>)
                    : t("about.closed")}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
      <div>
        <h2 className={TITLE_CLASS_NAME}>
          {t(hasDelivery ? "hero.localPickupOrDelivery" : "hero.localPickup")}
        </h2>
        {hasDelivery ? null : <p className={TEXT_CLASS_NAME}>{t("home.pickupText")}</p>}
        {address ? (
          <a
            href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 inline-flex min-h-11 items-center text-body-m font-semibold whitespace-pre-line underline underline-offset-4"
          >
            {address}
          </a>
        ) : null}
      </div>
      {isRequest ? (
        <div>
          <h2 className={TITLE_CLASS_NAME}>{t("home.confirmTitle")}</h2>
          <p className={TEXT_CLASS_NAME}>{t("home.confirmText")}</p>
        </div>
      ) : null}
    </StorefrontSection>
  );
};
