import { useLocale, useTranslations } from "next-intl";

import { type ConsentServiceId, getConsentService } from "@/lib/consent/services";

interface ConsentServiceListProps {
  services: readonly ConsentServiceId[];
  storeName: string;
}

/** Who gets which data, what for and for how long: the same words in the banner and the privacy page. */
export const ConsentServiceList = ({ services, storeName }: ConsentServiceListProps) => {
  const t = useTranslations("storefront.consent");
  const locale = useLocale();
  const countries = new Intl.DisplayNames(locale, { type: "region" });

  return (
    <ul className="flex flex-col gap-l">
      {services.map((id) => {
        const { name, provider, country, kept } = getConsentService(id);
        return (
          <li key={id} className="flex min-w-0 flex-col gap-xxs break-words">
            <span className="text-body-m font-medium">{name ?? t(`services.${id}.name`)}</span>
            <span className="text-body-m">{t(`services.${id}.purpose`)}</span>
            <span className="text-body-s text-muted-foreground">
              {[
                provider ?? storeName,
                country && countries.of(country),
                typeof kept === "string"
                  ? t(`kept.${kept}`)
                  : t("kept.months", { months: kept.months }),
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </li>
        );
      })}
    </ul>
  );
};
