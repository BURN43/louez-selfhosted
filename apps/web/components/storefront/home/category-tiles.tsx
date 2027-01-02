"use client";

import { ArrowRightIcon } from "lucide-react";

import { LayersIcon } from "@louez/ui/icons";
import { cn } from "@louez/utils";

import { StorefrontLink } from "@/components/storefront/ui/storefront-link";
import { SharedImage } from "@/components/ui/shared-image";
import type { CategoryTile } from "@/lib/utils/util.category-tiles";

interface CategoryTilesProps {
  tiles: CategoryTile[];
}

/** Columns and image height per number of tiles, so a row is always full. */
const getLayout = (count: number) => {
  if (count === 1)
    return { grid: "grid-cols-1", image: "h-52 lg:h-100", name: "lg:text-[1.75rem]" };
  if (count === 2)
    return { grid: "grid-cols-2", image: "aspect-5/4 lg:aspect-3/2", name: "lg:text-[1.75rem]" };
  if (count === 3)
    return {
      grid: "grid-cols-2 lg:grid-cols-3 max-lg:[&>:first-child]:col-span-2",
      image: "h-36 lg:h-80",
      name: "lg:text-[1.625rem]",
    };
  return {
    grid: cn(
      "grid-cols-2 max-md:[&>:last-child:nth-child(odd)]:col-span-2 md:grid-cols-3",
      // Five and six fill rows of three; four, seven and eight rows of four.
      count !== 5 && count !== 6 && "lg:grid-cols-4",
    ),
    image: "h-34 lg:h-64",
    name: "lg:text-body-xl",
  };
};

/** The store's categories as framed photos over a black name bar. */
export const CategoryTiles = ({ tiles }: CategoryTilesProps) => {
  if (tiles.length === 0) return null;
  const layout = getLayout(tiles.length);

  return (
    <ul className={cn("grid gap-2.5 lg:gap-4", layout.grid)} data-slot="category-tiles">
      {tiles.map((tile) => (
        <li key={tile.id} className="flex">
          <StorefrontLink
            href={tile.href}
            className="flex w-full min-w-0 flex-col border border-foreground bg-foreground text-background"
          >
            <SharedImage
              src={tile.imageUrl}
              alt=""
              fill
              sizes={
                tiles.length === 1
                  ? "(min-width: 1440px) 1344px, 100vw"
                  : "(min-width: 1440px) 664px, 50vw"
              }
              fallbackIcon={LayersIcon}
              containerClassName={cn("w-full shrink-0 lg:aspect-auto", layout.image)}
            />
            <span className="flex min-h-12 flex-1 items-center justify-between gap-m px-l py-m lg:min-h-18 lg:px-xxl">
              <span
                className={cn(
                  "min-w-0 font-heavy [overflow-wrap:anywhere] hyphens-auto text-body-m lg:storefront-heading",
                  layout.name,
                )}
              >
                {tile.name}
              </span>
              <ArrowRightIcon aria-hidden className="size-4.5 shrink-0 lg:size-6" />
            </span>
          </StorefrontLink>
        </li>
      ))}
    </ul>
  );
};
