"use client";

import { useCallback, useMemo, useRef, useState } from "react";

import Image from "next/image";

import { ExpandIcon, PlayIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { MediaLightbox } from "@louez/ui";
import { cn } from "@louez/utils";

import { ProductImage } from "@/components/product/product-image";
import { ConsentGate } from "@/components/storefront/consent/consent-gate";
import { useMissingImages } from "@/hooks/use-missing-images";
import { canOptimizeImage } from "@/lib/storage/image-optimizer";
import { extractYouTubeVideoId } from "@/lib/youtube";

const IMAGE_ASPECT_RATIO = 3 / 2;

type GalleryItem = { kind: "image" | "video"; src: string };

interface ProductGalleryProps {
  images: string[];
  videoUrl: string | null;
  productName: string;
  className?: string;
  /** Embedded previews can keep the gallery without opening a focus-trapping lightbox. */
  allowLightbox?: boolean;
}

const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The player itself, for a visitor who allowed external content. */
const VideoFrame = ({ url, title }: { url: string; title: string }) => (
  <iframe
    src={`https://www.youtube-nocookie.com/embed/${extractYouTubeVideoId(url) ?? ""}`}
    title={title}
    loading="lazy"
    allow="fullscreen; picture-in-picture; encrypted-media"
    className="block aspect-3/2 w-full border-0 bg-foreground"
  />
);

/**
 * One snap track for every screen, edge to edge on phones; the square
 * thumbnails under it drive the same track. A photo opens the lightbox; the
 * video, always a YouTube one, is a link, and plays in place for a visitor who
 * allowed external content: nothing is asked of YouTube before.
 */
export const ProductGallery = ({
  images,
  videoUrl,
  productName,
  className,
  allowLightbox = true,
}: ProductGalleryProps) => {
  const t = useTranslations("storefront.product");
  const tCommon = useTranslations("common");

  const { missingImages, markMissing } = useMissingImages();
  const photos = useMemo(
    () => images.filter((src) => !missingImages.has(src)),
    [images, missingImages],
  );
  const items: GalleryItem[] = [
    ...photos.map((src) => ({ kind: "image" as const, src })),
    ...(videoUrl ? [{ kind: "video" as const, src: videoUrl }] : []),
  ];

  const [selectedIndex, setSelectedIndex] = useState(0);
  // `lightboxIndex` outlives `isLightboxOpen`: the viewer flies back to its
  // source while the closing animation runs.
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [previewSources, setPreviewSources] = useState<Record<number, string>>({});
  const trackRef = useRef<HTMLUListElement | null>(null);
  // Keyed by index, not URL — the same image can legitimately appear twice.
  const slideRefs = useRef(new Map<number, HTMLElement>());

  const itemAlt = useCallback(
    (index: number) =>
      items.length > 1
        ? t("gallery.imageAlt", { name: productName, index: index + 1 })
        : productName,
    [items.length, productName, t],
  );

  const scrollToIndex = useCallback((index: number) => {
    const track = trackRef.current;
    if (!track) return;
    track.scrollTo({
      left: index * track.clientWidth,
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
  }, []);

  const handleTrackScroll = () => {
    const track = trackRef.current;
    if (!track || track.clientWidth === 0) return;
    setSelectedIndex(Math.round(track.scrollLeft / track.clientWidth));
  };

  const openLightbox = (index: number) => {
    if (!allowLightbox) return;
    const previews: Record<number, string> = {};
    for (const [slideIndex, slide] of slideRefs.current) {
      const image = slide.querySelector("img");
      if (image?.complete && image.naturalWidth > 0) previews[slideIndex] = image.currentSrc;
    }
    setPreviewSources(previews);
    setLightboxIndex(index);
    setIsLightboxOpen(true);
  };

  const syncLightboxIndex = useCallback((index: number) => {
    const track = trackRef.current;
    if (track) track.scrollTo({ left: index * track.clientWidth, behavior: "instant" });
  }, []);

  const resolveSource = useCallback((index: number) => slideRefs.current.get(index) ?? null, []);

  if (items.length === 0) {
    return (
      <ProductImage
        src={null}
        alt={productName}
        containerClassName={cn("aspect-3/2 w-full rounded-none", className)}
      />
    );
  }

  const counter = (index: number) => (
    <span
      className={cn(
        "absolute end-3 bottom-3 flex items-center gap-s corner-m px-m py-xs",
        "bg-foreground text-body-s text-background tabular-nums",
        items.length === 1 && "lg:hidden",
      )}
    >
      {items.length > 1 ? (
        t("gallery.counter", { current: index + 1, total: items.length })
      ) : (
        <ExpandIcon aria-hidden className="size-4" />
      )}
    </span>
  );

  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5 lg:gap-2", className)}>
      <ul
        ref={trackRef}
        onScroll={handleTrackScroll}
        aria-label={t("gallery.label", { name: productName })}
        className="-mx-xl flex snap-x snap-mandatory overflow-x-auto bg-muted lg:mx-zero lg:corner-m [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {items.map((item, index) => (
          <li
            key={`${item.src}-${index}`}
            ref={(node) => {
              if (node) slideRefs.current.set(index, node);
              else slideRefs.current.delete(index);
            }}
            className="w-full shrink-0 snap-center"
          >
            {item.kind === "image" ? (
              <button
                type="button"
                onClick={() => openLightbox(index)}
                aria-label={t("gallery.zoom")}
                className="relative block w-full cursor-zoom-in focus-visible:-outline-offset-4"
              >
                <ProductImage
                  src={item.src}
                  alt={itemAlt(index)}
                  sizes="(min-width: 1376px) 760px, (min-width: 1024px) 56vw, 100vw"
                  priority={index === 0}
                  inset={false}
                  className="object-cover mix-blend-multiply dark:mix-blend-normal"
                  containerClassName="aspect-3/2 w-full rounded-none"
                  onError={() => markMissing(item.src)}
                />
                {counter(index)}
              </button>
            ) : (
              <ConsentGate
                service="youtube"
                fallback={
                  <a
                    href={/^https?:/.test(item.src) ? item.src : `https://${item.src}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="relative flex aspect-3/2 w-full flex-col items-center justify-center gap-l bg-muted text-body-m font-medium focus-visible:-outline-offset-4"
                  >
                    <span className="flex size-14 items-center justify-center bg-foreground text-background">
                      <PlayIcon aria-hidden className="ml-xxs size-6" />
                    </span>
                    {t("gallery.video")}
                    {counter(index)}
                  </a>
                }
              >
                <VideoFrame url={item.src} title={`${productName} (YouTube)`} />
              </ConsentGate>
            )}
          </li>
        ))}
      </ul>

      {items.length > 1 ? (
        <ul className="grid auto-cols-[calc((100%-4*0.375rem)/5)] grid-flow-col gap-1.5 overflow-x-auto [scrollbar-width:none] lg:auto-cols-[calc((100%-4*0.5rem)/5)] lg:gap-2 [&::-webkit-scrollbar]:hidden">
          {items.map((item, index) => (
            <li key={`thumb-${item.src}-${index}`}>
              <button
                type="button"
                onClick={() => scrollToIndex(index)}
                onDoubleClick={() => openLightbox(index)}
                aria-current={selectedIndex === index ? "true" : undefined}
                aria-label={item.kind === "video" ? t("gallery.video") : itemAlt(index)}
                className="relative block aspect-square w-full overflow-hidden corner-m bg-muted focus-visible:-outline-offset-4"
              >
                {item.kind === "image" ? (
                  <ProductImage
                    src={item.src}
                    alt=""
                    sizes="(min-width: 1024px) 150px, 20vw"
                    inset={false}
                    className="mix-blend-multiply dark:mix-blend-normal"
                    containerClassName="absolute inset-0 aspect-auto rounded-none"
                  />
                ) : (
                  <span className="flex size-full items-center justify-center bg-muted text-muted-foreground">
                    <PlayIcon aria-hidden className="size-5" />
                  </span>
                )}
                {/* Over the photo: an outline on the button would be clipped by it. */}
                {selectedIndex === index ? (
                  <span
                    aria-hidden
                    className="absolute inset-0 corner-m border-2 border-foreground"
                  />
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {lightboxIndex !== null ? (
        <MediaLightbox
          items={photos}
          initialIndex={lightboxIndex}
          open={isLightboxOpen}
          getItemKey={(src, index) => `${src}-${index}`}
          getAspectRatio={() => IMAGE_ASPECT_RATIO}
          resolveSource={resolveSource}
          // Swiping in the viewer moves the track underneath, so closing
          // lands on the slide the visitor actually ended on.
          onIndexChange={syncLightboxIndex}
          onOpenChange={(next) => {
            if (!next) setIsLightboxOpen(false);
          }}
          onClosed={() => setLightboxIndex(null)}
          labels={{
            dialog: t("gallery.label", { name: productName }),
            close: tCommon("close"),
            previous: tCommon("previous"),
            next: tCommon("next"),
          }}
          renderItem={({ item: src, index }) => (
            <>
              {previewSources[index] ? (
                <Image
                  src={previewSources[index]}
                  alt=""
                  fill
                  unoptimized
                  loading="eager"
                  draggable={false}
                  className="object-cover"
                />
              ) : null}
              <Image
                src={src}
                unoptimized={!canOptimizeImage(src)}
                alt={itemAlt(index)}
                fill
                sizes="92vw"
                draggable={false}
                loading="eager"
                className="object-cover"
              />
            </>
          )}
        />
      ) : null}
    </div>
  );
};
