import type { CSSProperties } from "react";

import { cn } from "@louez/utils";
import type { CategoryIcon as CategoryIconName } from "@louez/validations";

interface CategoryIconProps {
  /** A category's drawing, or the one that stands for the whole catalog. */
  icon: CategoryIconName | "all";
  /** Replaces the theme's primary colour, where the store's own theme does not apply. */
  color?: string;
  className?: string;
}

/** Line drawing of a kind of equipment, filled with the theme's primary colour. */
export const CategoryIcon = ({ icon, color, className }: CategoryIconProps) => (
  <svg
    aria-hidden
    className={cn(
      "text-foreground [--icon-fill:var(--primary)] [--icon-paper:var(--background)]",
      className,
    )}
    style={color ? ({ "--icon-fill": color } as CSSProperties) : undefined}
  >
    <use href={`/images/category-icons.svg#${icon}`} />
  </svg>
);
