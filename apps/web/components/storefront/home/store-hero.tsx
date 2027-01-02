import type { ReactNode } from "react";

import { cn, hasRichTextContent } from "@louez/utils";

import { HeroImageSlider } from "@/components/storefront/home/hero-image-slider";
import { STOREFRONT_CONTAINER_CLASS_NAME } from "@/components/storefront/ui/storefront-container.constants";

/** Three lines at the large size; a longer title steps down so the action stays in view. */
const MAX_LARGE_HEADING_CHARACTERS = 36;

interface StoreHeroProps {
  heading: string;
  /** One line under the heading, sanitised editor HTML (inline marks only). */
  tagline?: string | null;
  /** Stands in for the tagline until the store writes one. */
  defaultLine: string;
  images?: string[];
  /** The main action: the period button. */
  children: ReactNode;
}

/**
 * The home's first screen: what the store rents, its photo, one action.
 * Side by side from `lg`; stacked and short on phones, where the category
 * tiles below have to stay in view without scrolling.
 */
export const StoreHero = ({
  heading,
  tagline,
  defaultLine,
  images = [],
  children,
}: StoreHeroProps) => {
  const hasImages = images.length > 0;

  return (
    <section aria-labelledby="store-hero-title" data-slot="store-hero">
      <div
        className={cn(
          STOREFRONT_CONTAINER_CLASS_NAME,
          "flex flex-col lg:grid lg:gap-x-6",
          hasImages
            ? "lg:min-h-145 lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)] lg:grid-rows-[1fr_auto_auto_1fr]"
            : "pb-l lg:max-w-360 lg:grid-cols-[minmax(0,8fr)_minmax(0,5fr)] lg:py-16",
        )}
      >
        <div className="pt-m lg:row-start-2 lg:pt-zero">
          <h1
            id="store-hero-title"
            className={cn(
              "storefront-heading leading-none",
              heading.length > MAX_LARGE_HEADING_CHARACTERS
                ? "text-[clamp(1.625rem,7.2vw,1.875rem)] lg:text-[clamp(2.25rem,3.2vw,2.875rem)]"
                : "text-[clamp(1.875rem,9vw,2.375rem)] lg:text-[clamp(3rem,4.75vw,4.25rem)]",
            )}
          >
            {heading}
          </h1>
          {/* Phones keep the first screen for the photo, the button and the tiles. */}
          <div className="mt-6 hidden text-body-l text-muted-foreground lg:block [&_a]:underline [&_p]:m-0">
            {hasRichTextContent(tagline) ? (
              <div dangerouslySetInnerHTML={{ __html: tagline ?? "" }} />
            ) : (
              <p>{defaultLine}</p>
            )}
          </div>
        </div>

        {hasImages ? (
          <div className="relative -mx-xl mt-m h-[min(54vw,15rem)] overflow-hidden lg:col-start-2 lg:row-span-4 lg:row-start-1 lg:-me-12 lg:ms-zero lg:mt-zero lg:h-full">
            <HeroImageSlider images={images} />
          </div>
        ) : null}

        <div className={cn("lg:mt-7", hasImages ? "mt-s lg:row-start-3" : "mt-xl lg:max-w-md")}>
          {children}
        </div>
      </div>
    </section>
  );
};
