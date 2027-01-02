"use client";

import { useState } from "react";

import Image from "next/image";

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { cn } from "@louez/utils";

import { canOptimizeImage } from "@/lib/storage/image-optimizer";

/**
 * Width of the photo itself, which `object-cover` can draw wider than its
 * frame: asking for the frame's width would upscale a cropped panorama.
 */
const HERO_IMAGE_SIZES = "(min-width: 1440px) 1060px, (min-width: 1024px) 74vw, 115vw";

const BUTTON_CLASS_NAME =
  "flex size-11 items-center justify-center bg-background text-foreground hover:bg-muted";

interface HeroImageSliderProps {
  images: string[];
}

/** The hero's photos, one at a time; the visitor turns them, nothing moves on its own. */
export const HeroImageSlider = ({ images }: HeroImageSliderProps) => {
  const t = useTranslations("storefront.hero");
  const [index, setIndex] = useState(0);
  const count = images.length;
  const goTo = (next: number) => setIndex((next + count) % count);

  return (
    <div className="absolute inset-0" data-slot="hero-image-slider">
      {images.map((src, slide) => (
        <Image
          key={src}
          src={src}
          unoptimized={!canOptimizeImage(src)}
          alt=""
          fill
          priority={slide === 0}
          sizes={HERO_IMAGE_SIZES}
          // A cut-out on near-white keeps a faint edge on the white page: 2% more
          // light takes that ground to white and leaves a photo unchanged to the eye.
          className={cn(
            "object-cover object-[50%_58%] brightness-[1.02]",
            slide !== index && "invisible",
          )}
        />
      ))}

      {count > 1 ? (
        <div
          role="group"
          aria-label={t("slides")}
          className="absolute end-0 bottom-0 flex items-center bg-background text-body-s tabular-nums lg:end-12"
        >
          <button
            type="button"
            onClick={() => goTo(index - 1)}
            className={BUTTON_CLASS_NAME}
            aria-label={t("previousImage")}
          >
            <ChevronLeftIcon aria-hidden className="size-5" />
          </button>
          <span aria-live="polite" aria-label={t("goToImage", { index: index + 1, count })}>
            {index + 1} / {count}
          </span>
          <button
            type="button"
            onClick={() => goTo(index + 1)}
            className={BUTTON_CLASS_NAME}
            aria-label={t("nextImage")}
          >
            <ChevronRightIcon aria-hidden className="size-5" />
          </button>
        </div>
      ) : null}
    </div>
  );
};
