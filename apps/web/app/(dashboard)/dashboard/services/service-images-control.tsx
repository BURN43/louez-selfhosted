"use client";

import { ImagePlusIcon, XIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { SERVICE_IMAGES_MAX } from "@louez/api/contracts/store-services";
import { Spinner, toastManager } from "@louez/ui";

import { ImageUploadValidationError } from "@/hooks/use-image-upload";
import { IMAGE_UPLOAD_MIME_TYPES } from "@/lib/uploads/image-upload";

interface ServiceImagesControlProps {
  images: string[];
  upload: (file: File) => Promise<{ url: string }>;
  isUploading: boolean;
  /** From the first file to the last: a save in between would leave some out. */
  onUploadingChange: (isUploading: boolean) => void;
  onChange: (images: string[]) => void;
}

/** The service's own photos; the first one is shared with its link. */
export const ServiceImagesControl = ({
  images,
  upload,
  isUploading,
  onUploadingChange,
  onChange,
}: ServiceImagesControlProps) => {
  const t = useTranslations("dashboard.services");
  const tErrors = useTranslations("errors");

  const add = async (files: File[]) => {
    let all = images;
    onUploadingChange(true);
    for (const file of files.slice(0, SERVICE_IMAGES_MAX - images.length)) {
      try {
        all = [...all, (await upload(file)).url];
        onChange(all);
      } catch (error) {
        toastManager.add({
          title: tErrors(error instanceof ImageUploadValidationError ? "invalidData" : "generic"),
          type: "error",
        });
      }
    }
    onUploadingChange(false);
  };

  return (
    <div className="space-y-m">
      <p className="text-body-m font-medium">{t("images")}</p>
      <ul className="grid grid-cols-3 gap-m sm:grid-cols-4">
        {images.map((image, index) => (
          <li key={image} className="relative aspect-square overflow-hidden corner-m edge-s">
            <img src={image} alt="" className="size-full object-cover" />
            <button
              type="button"
              aria-label={t("removeImage", { index: index + 1 })}
              onClick={() => onChange(images.filter((other) => other !== image))}
              className="absolute end-0 top-0 flex size-11 items-start justify-end p-1.5"
            >
              <span className="flex size-6 items-center justify-center corner-full bg-foreground text-background">
                <XIcon aria-hidden className="size-4" />
              </span>
            </button>
          </li>
        ))}
        {images.length < SERVICE_IMAGES_MAX ? (
          <li className="aspect-square">
            <label className="flex size-full cursor-pointer flex-col items-center justify-center gap-s corner-m border border-dashed border-input p-s text-center text-body-s font-medium hover:bg-muted has-focus-visible:outline-2 has-focus-visible:outline-ring">
              {isUploading ? <Spinner /> : <ImagePlusIcon aria-hidden className="size-5" />}
              {t("addImages")}
              <input
                type="file"
                multiple
                accept={IMAGE_UPLOAD_MIME_TYPES.join(",")}
                disabled={isUploading}
                className="sr-only"
                onChange={(event) => {
                  const files = [...(event.target.files ?? [])];
                  event.target.value = "";
                  if (files.length > 0) void add(files);
                }}
              />
            </label>
          </li>
        ) : null}
      </ul>
    </div>
  );
};
