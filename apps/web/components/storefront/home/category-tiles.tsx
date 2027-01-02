"use client";

import { useTranslations } from "next-intl";

import { cn } from "@louez/utils";

import { CategoryIcon } from "@/components/categories/category-icon";
import { StorefrontLink } from "@/components/storefront/ui/storefront-link";
import { SharedImage } from "@/components/ui/shared-image";
import type { CategoryTile } from "@/lib/utils/util.category-tiles";

interface CategoryTilesProps {
  tiles: CategoryTile[];
  /** The last tile, which leads to everything; the whole catalog by default. */
  all?: { label: string; href: string };
}

/** Columns per number of tiles, "all" included, so the desktop row is always full. */
const COLUMNS: Record<number, string> = {
  2: "lg:grid-cols-2",
  3: "sm:grid-cols-3",
  4: "sm:grid-cols-4",
  5: "sm:grid-cols-3 lg:grid-cols-5",
  6: "sm:grid-cols-3 lg:grid-cols-6",
  7: "sm:grid-cols-4 lg:grid-cols-7",
  8: "sm:grid-cols-4 xl:grid-cols-8",
};

const TILE_CLASS_NAME =
  "group flex min-h-29 w-full flex-col justify-between gap-2.5 rounded-[6px] border border-border p-3.5 text-body-m font-semibold hover:border-foreground hover:inset-ring hover:inset-ring-foreground lg:min-h-37 lg:p-4";
const VISUAL_CLASS_NAME = "storefront-nudge size-13.5 shrink-0 lg:size-16";

/** The store's categories, each with its photo or a drawing, then everything at once. */
export const CategoryTiles = ({ tiles, all }: CategoryTilesProps) => {
  const t = useTranslations("storefront.home");
  if (tiles.length === 0) return null;

  return (
    <ul
      className={cn("grid grid-cols-2 gap-2 lg:gap-3", COLUMNS[tiles.length + 1])}
      data-slot="category-tiles"
    >
      {tiles.map((tile) => (
        <li key={tile.id} className="flex min-w-0">
          <StorefrontLink href={tile.href} className={cn("storefront-press", TILE_CLASS_NAME)}>
            {tile.imageUrl ? (
              <SharedImage
                src={tile.imageUrl}
                alt=""
                fill
                sizes="64px"
                inset={false}
                fallbackIcon={() => <CategoryIcon icon={tile.icon} className="size-full" />}
                containerClassName={cn(VISUAL_CLASS_NAME, "rounded-[4px]")}
              />
            ) : (
              <CategoryIcon icon={tile.icon} className={VISUAL_CLASS_NAME} />
            )}
            <span
              className={cn(
                "hyphens-auto [overflow-wrap:anywhere]",
                // The long names of trades fit a phone's tile whole.
                all && "max-lg:tracking-tight",
              )}
            >
              {tile.name}
            </span>
          </StorefrontLink>
        </li>
      ))}
      <li className={cn("flex min-w-0", tiles.length % 2 === 0 && "max-sm:col-span-2")}>
        <StorefrontLink
          href={all?.href ?? "/catalog"}
          className={cn("storefront-press", TILE_CLASS_NAME)}
        >
          <CategoryIcon icon="all" className={VISUAL_CLASS_NAME} />
          {all?.label ?? t("allEquipment")}
        </StorefrontLink>
      </li>
    </ul>
  );
};
