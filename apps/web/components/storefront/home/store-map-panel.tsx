import { getTranslations } from "next-intl/server";

import { MapPinIcon } from "@louez/ui/icons";
import { cn } from "@louez/utils";

import { MapOnTap } from "@/components/storefront/map-on-tap";
import { StoreMapLazy } from "@/components/storefront/store-map-lazy";

interface StoreMapPanelProps {
  name: string;
  address: string;
  latitude: string | null;
  longitude: string | null;
  /** Its height, as a minimum: the words before the map may need more. */
  className?: string;
}

const buildSearchUrl = (address: string): string =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;

const buildDirectionsUrl = (address: string): string =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`;

const toCoordinate = (value: string | null): number | null => {
  const parsed = value === null ? NaN : Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : null;
};

/** The store on a map, once tapped, when its coordinates are known, a "view on map" link otherwise. */
export const StoreMapPanel = async ({
  name,
  address,
  latitude,
  longitude,
  className,
}: StoreMapPanelProps) => {
  const t = await getTranslations("storefront.home");
  const lat = toCoordinate(latitude);
  const lng = toCoordinate(longitude);

  return (
    <div className={cn("grid overflow-hidden corner-xl bg-muted", className)}>
      {lat !== null && lng !== null ? (
        <MapOnTap address={address} directionsHref={buildDirectionsUrl(address)}>
          <StoreMapLazy latitude={lat} longitude={lng} storeName={name} address={address} />
        </MapOnTap>
      ) : (
        <a
          href={buildSearchUrl(address)}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(
            "flex h-full flex-col items-center justify-center gap-m",
            "p-xxl",
            "text-center",
            "transition-colors",
            "hover:bg-muted/70",
          )}
        >
          <MapPinIcon aria-hidden className="size-8 text-muted-foreground" />
          <span className="text-body-m font-medium">{t("viewOnMap")}</span>
        </a>
      )}
    </div>
  );
};
