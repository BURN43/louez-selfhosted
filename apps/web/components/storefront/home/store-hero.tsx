import type { ReactNode } from "react";

import { hasRichTextContent } from "@louez/utils";

import { HeroImageSlider } from "@/components/storefront/home/hero-image-slider";
import { STOREFRONT_CONTAINER_CLASS_NAME } from "@/components/storefront/ui/storefront-container.constants";

interface StoreHeroProps {
  heading: string;
  /** One line under the heading, sanitised editor HTML (inline marks only). */
  tagline?: string | null;
  images?: string[];
  /** The main action: the search. */
  children: ReactNode;
}

/** The home's first screen: one question and the search that answers it, on a black band. */
export const StoreHero = ({ heading, tagline, images = [], children }: StoreHeroProps) => (
  <section aria-labelledby="store-hero-title" data-slot="store-hero">
    <div className="bg-[#111] py-8 text-white lg:pt-14 lg:pb-15">
      <div className={STOREFRONT_CONTAINER_CLASS_NAME}>
        <h1
          id="store-hero-title"
          className="text-[2.0625rem] leading-[1.1] font-heavy tracking-[-0.02em] text-balance [overflow-wrap:anywhere] lg:text-[3.25rem]"
        >
          {heading}
        </h1>
        {hasRichTextContent(tagline) ? (
          <div
            className="mt-m text-body-m lg:text-body-l [&_a]:underline [&_p]:m-0"
            dangerouslySetInnerHTML={{ __html: tagline ?? "" }}
          />
        ) : null}
        <div className="mt-5.5 lg:mt-7.5">{children}</div>
      </div>
    </div>
    {images.length > 0 ? (
      <div className="relative h-[min(54vw,15rem)] overflow-hidden lg:h-110">
        <HeroImageSlider images={images} />
      </div>
    ) : null}
  </section>
);
