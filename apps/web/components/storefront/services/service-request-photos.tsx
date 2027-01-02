"use client";

import { useEffect, useState } from "react";

import { ImagePlusIcon, XIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import {
  SERVICE_REQUEST_PHOTO_BYTES,
  SERVICE_REQUEST_PHOTO_TYPES,
  SERVICE_REQUEST_PHOTOS_MAX,
} from "@louez/api/contracts/service-requests";
import { Spinner } from "@louez/ui/components/spinner";

import { shrinkPhoto } from "@/lib/storefront/util.shrink-photo";

interface ServiceRequestPhotosProps {
  photos: File[];
  onChange: (photos: File[]) => void;
}

const TILE_CLASS_NAME = "relative aspect-square overflow-hidden corner-m";

const PhotoPreview = ({ photo }: { photo: File }) => {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const created = URL.createObjectURL(photo);
    setUrl(created);
    return () => URL.revokeObjectURL(created);
  }, [photo]);
  // oxlint-disable-next-line next/no-img-element -- A file still on the phone.
  return url ? <img src={url} alt="" className="size-full object-cover" /> : null;
};

/** The customer's photos, still on their phone: sent with the rest of the form. */
export const ServiceRequestPhotos = ({ photos, onChange }: ServiceRequestPhotosProps) => {
  const t = useTranslations("storefront.services");
  const tCommon = useTranslations("common");
  const [isReading, setIsReading] = useState(false);
  const [error, setError] = useState<"photoType" | "photoCount" | null>(null);

  const add = async (files: File[]) => {
    setIsReading(true);
    const shrunk: File[] = [];
    // One at a time: a phone's memory does not hold six full photos.
    for (const file of files.slice(0, SERVICE_REQUEST_PHOTOS_MAX)) {
      shrunk.push(await shrinkPhoto(file));
    }
    const readable = shrunk.filter(
      ({ type, size }) =>
        SERVICE_REQUEST_PHOTO_TYPES.some((allowed) => allowed === type) &&
        size <= SERVICE_REQUEST_PHOTO_BYTES,
    );
    const all = [...photos, ...readable];
    setError(
      readable.length < shrunk.length
        ? "photoType"
        : all.length > SERVICE_REQUEST_PHOTOS_MAX || files.length > SERVICE_REQUEST_PHOTOS_MAX
          ? "photoCount"
          : null,
    );
    onChange(all.slice(0, SERVICE_REQUEST_PHOTOS_MAX));
    setIsReading(false);
  };

  return (
    <div className="grid gap-m">
      <p className="text-body-m font-medium">
        {t("photos")} ({tCommon("optional")})
      </p>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {photos.map((photo, index) => (
          <li key={`${photo.name}-${photo.size}-${photo.lastModified}`} className={TILE_CLASS_NAME}>
            <PhotoPreview photo={photo} />
            <button
              type="button"
              aria-label={t("removePhoto", { index: index + 1 })}
              onClick={() => {
                setError(null);
                onChange(photos.filter((other) => other !== photo));
              }}
              className="absolute end-0 top-0 flex size-11 items-start justify-end p-1.5"
            >
              <span className="flex size-6 items-center justify-center corner-full bg-foreground text-background">
                <XIcon aria-hidden className="size-4" />
              </span>
            </button>
          </li>
        ))}
        {photos.length < SERVICE_REQUEST_PHOTOS_MAX ? (
          <li className={TILE_CLASS_NAME}>
            <label className="flex size-full cursor-pointer flex-col items-center justify-center gap-s corner-m border border-dashed border-control p-s text-center text-body-s font-medium hover:bg-muted has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-ring">
              {isReading ? <Spinner /> : <ImagePlusIcon aria-hidden className="size-6" />}
              {t("addPhotos")}
              <input
                type="file"
                multiple
                // A phone turns its own format into JPEG when only these are allowed.
                accept={SERVICE_REQUEST_PHOTO_TYPES.join(",")}
                disabled={isReading}
                aria-describedby="service-request-photos-hint"
                onChange={(event) => {
                  const files = [...(event.target.files ?? [])];
                  event.target.value = "";
                  if (files.length > 0) void add(files);
                }}
                className="sr-only"
              />
            </label>
          </li>
        ) : null}
      </ul>
      {error ? (
        <p role="alert" className="text-body-m text-destructive">
          {t(`errors.${error}`, { max: SERVICE_REQUEST_PHOTOS_MAX })}
        </p>
      ) : null}
      <p id="service-request-photos-hint" className="text-body-s text-muted-foreground">
        {t("photosHint", { max: SERVICE_REQUEST_PHOTOS_MAX })}
      </p>
    </div>
  );
};
