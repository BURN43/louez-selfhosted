"use client";

import { useRef, useState } from "react";

import { useTranslations } from "next-intl";

import type { ConditionRating } from "@louez/types";
import { MediaLightbox } from "@louez/ui/components/media-lightbox";

export interface DepartureState {
  condition: ConditionRating;
  notes: string | null;
  photos: { id: string; url: string; thumbnailUrl: string | null }[];
  /** The kilometres read, whatever point asked for them. */
  kilometres?: string | null;
  /** What was noted for each point of the checklist. */
  points?: Record<string, boolean | string>;
}

/** How the item left, above how it comes back: its state, note and photos, to compare. */
export const DepartureStateStrip = ({ state }: { state: DepartureState }) => {
  const t = useTranslations("dashboard.settings.inspection");
  const tCommon = useTranslations("common");
  const thumbnails = useRef(new Map<string, HTMLElement>());
  const [viewer, setViewer] = useState<{ index: number; open: boolean } | null>(null);
  const [ratios, setRatios] = useState<Record<string, number>>({});

  return (
    <div className="mt-l">
      <p className="text-body-s text-muted-foreground max-md:text-body-m">
        {t("wizard.atPickup", { condition: t(`conditions.${state.condition}`) })}
        {state.notes ? ` · ${state.notes}` : ""}
      </p>
      {state.photos.length > 0 ? (
        <div className="mt-s flex gap-s overflow-x-auto p-px">
          {state.photos.map((photo, index) => (
            <button
              key={photo.id}
              type="button"
              aria-label={t("wizard.photoPreview")}
              ref={(node) => {
                if (node) thumbnails.current.set(photo.id, node);
                else thumbnails.current.delete(photo.id);
              }}
              onClick={() => setViewer({ index, open: true })}
              className="size-16 shrink-0 overflow-hidden corner-xs edge-s bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photo.thumbnailUrl ?? photo.url}
                alt=""
                onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) => {
                  if (naturalHeight)
                    setRatios((all) => ({ ...all, [photo.id]: naturalWidth / naturalHeight }));
                }}
                className="size-full object-cover"
              />
            </button>
          ))}
        </div>
      ) : null}
      {viewer ? (
        <MediaLightbox
          items={state.photos}
          initialIndex={viewer.index}
          open={viewer.open}
          getItemKey={(photo) => photo.id}
          getAspectRatio={(photo) => ratios[photo.id] ?? 4 / 3}
          resolveSource={(_index, photo) => thumbnails.current.get(photo.id) ?? null}
          onOpenChange={(open) => {
            if (!open) setViewer((current) => current && { ...current, open: false });
          }}
          onClosed={() => setViewer(null)}
          labels={{
            dialog: t("wizard.photoPreview"),
            close: tCommon("close"),
            previous: tCommon("previous"),
            next: tCommon("next"),
          }}
          renderItem={({ item }) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={item.url} alt="" draggable={false} className="size-full object-contain" />
          )}
        />
      ) : null}
    </div>
  );
};
