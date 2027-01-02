"use client";

import { type ReactElement, type ReactNode, useState } from "react";

import { Camera, EllipsisVertical, ImageOff, Plus } from "lucide-react";
import { useTranslations } from "next-intl";

import { Badge, Button, Spinner } from "@louez/ui";
import { cn } from "@louez/utils";

import { PHONE_ROW_BUTTON } from "@/components/dashboard/phone/util.phone-tones";

const ON_PHOTO = cn(
  PHONE_ROW_BUTTON,
  "corner-s bg-background text-foreground hover:bg-background in-[.theme-lagon]:corner-s in-[.theme-lagon]:bg-background in-[.theme-lagon]:hover:bg-background in-[.theme-lagon]:shadow-[inset_0_0_0_1px_var(--foreground)]",
);

interface ProductPhoneGalleryProps {
  previews: string[];
  missing: ReadonlySet<string>;
  busy: boolean;
  isUploading: boolean;
  /** At the limit there is no place to add one; replacing still works. */
  canAdd: boolean;
  /** The file input that adds photos, inside the label that opens it. */
  addInput: ReactNode;
  onLoad: (preview: string, image: HTMLImageElement) => void;
  onMissing: (preview: string) => void;
  onView: (index: number) => void;
  onReplace: (index: number) => void;
  imageRef: (node: HTMLImageElement | null) => void;
  /** What an AI run or a past one says of the photo, over it. */
  renderState: (preview: string) => ReactNode;
  /** The photo's other actions; `onMoved` keeps it in view where it went. */
  renderMenu: (index: number, trigger: ReactElement, onMoved: (to: number) => void) => ReactNode;
}

/**
 * The product's photos on a phone: one large with its two buttons on it, the
 * others under it. Replaces the tiles below `md`, with the same actions.
 */
export const ProductPhoneGallery = ({
  previews,
  missing,
  busy,
  isUploading,
  canAdd,
  addInput,
  onLoad,
  onMissing,
  onView,
  onReplace,
  imageRef,
  renderState,
  renderMenu,
}: ProductPhoneGalleryProps) => {
  const t = useTranslations("dashboard.products.form");
  const [selected, setSelected] = useState(0);
  const index = Math.max(0, Math.min(selected, previews.length - 1));
  const preview = previews[index];

  return (
    <div className="flex flex-col gap-m md:hidden" data-phone-gallery>
      {preview ? (
        <div className="relative -mx-(--dashboard-gutter) aspect-2/1 overflow-hidden bg-muted">
          {missing.has(preview) ? (
            <div className="flex size-full items-center justify-center gap-m pb-xxl text-body-l text-muted-foreground">
              <ImageOff className="size-5" />
              {t("imageMissing")}
            </div>
          ) : (
            <button
              type="button"
              className="block size-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
              aria-label={t("openImageViewer")}
              onClick={() => onView(index)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                key={preview}
                ref={(node) => {
                  imageRef(node);
                  if (node?.complete && node.naturalWidth === 0) onMissing(preview);
                }}
                src={preview}
                alt=""
                className="size-full object-cover"
                onLoad={(event) => onLoad(preview, event.currentTarget)}
                onError={() => onMissing(preview)}
              />
            </button>
          )}
          {renderState(preview)}
          {index === 0 ? (
            <Badge
              variant="default"
              size="lg"
              data-photo-label
              className="pointer-events-none absolute start-2.5 top-2.5 corner-xs bg-foreground text-background"
            >
              {t("mainBadge")}
            </Badge>
          ) : null}
          <div className="pointer-events-none absolute inset-x-2.5 bottom-2.5 flex items-center justify-between gap-m *:pointer-events-auto">
            <Button
              type="button"
              variant="outline"
              className={ON_PHOTO}
              disabled={busy}
              onClick={() => onReplace(index)}
              data-attr="product.phone-replace-photo"
            >
              {isUploading ? <Spinner data-slot="icon" /> : <Camera data-slot="icon" />}
              {t("phone.replacePhoto")}
            </Button>
            {renderMenu(
              index,
              <Button
                type="button"
                variant="outline"
                className={ON_PHOTO}
                aria-label={t("imageActions", { position: index + 1 })}
              >
                {t("phone.more")}
                <EllipsisVertical data-slot="icon" />
              </Button>,
              setSelected,
            )}
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-5 gap-m">
        {previews.map((photo, place) => (
          <button
            key={photo}
            type="button"
            aria-label={t("phone.showPhoto", { position: place + 1 })}
            aria-pressed={place === index}
            onClick={() => setSelected(place)}
            className="h-11 w-full overflow-hidden corner-xs bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:ring-3 aria-pressed:ring-foreground"
          >
            {missing.has(photo) ? (
              <ImageOff className="mx-auto size-4 text-muted-foreground" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} alt="" className="size-full object-cover" />
            )}
          </button>
        ))}
        {canAdd ? (
          <label
            className={cn(
              "flex cursor-pointer items-center justify-center gap-s corner-xs edge-s border-dashed border-input text-body-l font-semibold has-focus-visible:ring-2 has-focus-visible:ring-ring",
              previews.length === 0 ? "col-span-full aspect-2/1" : "h-11",
            )}
          >
            {isUploading ? <Spinner className="size-5" /> : <Plus aria-hidden className="size-5" />}
            <span className={previews.length === 0 ? undefined : "sr-only"}>{t("addImage")}</span>
            {addInput}
          </label>
        ) : null}
      </div>
    </div>
  );
};
