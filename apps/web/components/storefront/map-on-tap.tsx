"use client";

import { type ReactNode, useRef, useState } from "react";

import { useTranslations } from "next-intl";

import { Button } from "@louez/ui/components/button";
import { ArrowUpRightIcon } from "@louez/ui/icons";
import { cn } from "@louez/utils";

interface MapPlaceholderProps {
  onLoad: () => void;
  directionsHref?: string | null;
  /** What the map would show, in words. */
  children?: ReactNode;
  className?: string;
}

/**
 * Where a storefront map will be. The map comes from OpenFreeMap, which then
 * sees the visitor's IP address: this calm surface says so and waits for a tap.
 * Until then nothing is asked of that server, so the store needs no banner.
 */
export const MapPlaceholder = ({
  onLoad,
  directionsHref,
  children,
  className,
}: MapPlaceholderProps) => {
  const t = useTranslations("storefront.map");
  const tHome = useTranslations("storefront.home");

  return (
    <div
      data-slot="map-placeholder"
      className={cn("flex flex-col items-center justify-center gap-l p-xl text-center", className)}
    >
      {children}
      <div className="flex flex-wrap justify-center gap-m">
        <Button type="button" variant="outline" className="h-11" onClick={onLoad}>
          {t("load")}
        </Button>
        {directionsHref ? (
          <Button
            variant="ghost"
            className="h-11"
            render={<a href={directionsHref} target="_blank" rel="noopener noreferrer" />}
          >
            {tHome("getDirections")}
            <ArrowUpRightIcon data-slot="icon" aria-hidden />
          </Button>
        ) : null}
      </div>
      <p className="max-w-80 text-body-s text-muted-foreground">{t("notice")}</p>
    </div>
  );
};

interface MapOnTapProps {
  address: string;
  directionsHref: string;
  /** The map, rendered only once it is wanted. */
  children: ReactNode;
}

/** A map of the store that loads when the visitor asks for it. */
export const MapOnTap = ({ address, directionsHref, children }: MapOnTapProps) => {
  const frameRef = useRef<HTMLDivElement>(null);
  const [isWanted, setIsWanted] = useState(false);

  return (
    <div ref={frameRef} tabIndex={-1} className="relative grid outline-none">
      {isWanted ? (
        <div className="absolute inset-0">{children}</div>
      ) : (
        <MapPlaceholder
          directionsHref={directionsHref}
          onLoad={() => {
            setIsWanted(true);
            // The button goes: the keyboard stays where the map appears.
            frameRef.current?.focus({ preventScroll: true });
          }}
        >
          <p className="text-body-m font-medium whitespace-pre-line">{address}</p>
        </MapPlaceholder>
      )}
    </div>
  );
};
