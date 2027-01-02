import { MapPinIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { cn } from "@louez/utils";

/** Where the store works, in its own words; nothing when it did not say. */
export const ServiceArea = ({ area, className }: { area?: string | null; className?: string }) => {
  const t = useTranslations("storefront.services");
  if (!area) return null;

  return (
    <p className={cn("flex gap-m text-body-m", className)}>
      <MapPinIcon aria-hidden className="mt-0.5 size-5 shrink-0" />
      <span>
        <span className="font-semibold">{t("area")}</span>
        <span className="block text-muted-foreground">{area}</span>
      </span>
    </p>
  );
};
