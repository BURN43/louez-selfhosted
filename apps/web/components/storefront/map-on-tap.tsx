"use client";

import { type ReactNode, useRef } from "react";

import { useTranslations } from "next-intl";

import { Button } from "@louez/ui/components/button";
import { ArrowUpRightIcon } from "@louez/ui/icons";
import { cn } from "@louez/utils";

import { ConsentGate, type ConsentGateState } from "@/components/storefront/consent/consent-gate";

interface MapPlaceholderProps {
  gate: ConsentGateState;
  directionsHref?: string | null;
  /** What the map would show, in words. */
  children?: ReactNode;
  className?: string;
}

/**
 * Where a storefront map will be. The map comes from OpenFreeMap, which then
 * sees the visitor's IP address: until they agree to external content, this calm
 * surface says so and waits for a tap, once or for good.
 */
export const MapPlaceholder = ({
  gate,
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
        <Button type="button" variant="outline" className="h-11" onClick={gate.openOnce}>
          {t("load")}
        </Button>
        {gate.openAlways ? (
          <Button type="button" variant="outline" className="h-11" onClick={gate.openAlways}>
            {t("always")}
          </Button>
        ) : null}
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

/** A map of the store that loads when the visitor asks for it, or allowed it before. */
export const MapOnTap = ({ address, directionsHref, children }: MapOnTapProps) => {
  const frameRef = useRef<HTMLDivElement>(null);
  // The button goes: the keyboard stays where the map appears.
  const keepFocus = (open: () => void) => () => {
    open();
    frameRef.current?.focus({ preventScroll: true });
  };

  return (
    <div ref={frameRef} tabIndex={-1} className="relative grid outline-none">
      <ConsentGate
        service="openfreemap"
        fallback={(gate) => (
          <MapPlaceholder
            directionsHref={directionsHref}
            gate={{
              ...gate,
              openOnce: keepFocus(gate.openOnce),
              openAlways: gate.openAlways && keepFocus(gate.openAlways),
            }}
          >
            <p className="text-body-m font-medium whitespace-pre-line">{address}</p>
          </MapPlaceholder>
        )}
      >
        <div className="absolute inset-0">{children}</div>
      </ConsentGate>
    </div>
  );
};
