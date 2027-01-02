"use client";

import { Button } from "@louez/ui";
import { BagPlusIcon } from "@louez/ui/icons";
import { cn } from "@louez/utils";

interface QuickAddButtonProps {
  /** Visible label, and the accessible name. */
  label: string;
  onClick: () => void;
  className?: string;
}

/**
 * The one-tap add of a product card: a bar at the bottom of the card image.
 * It appears on hover or keyboard focus; touch screens get a square button
 * in the corner instead.
 */
export const QuickAddButton = ({ label, onClick, className }: QuickAddButtonProps) => (
  <Button
    data-slot="product-quick-add"
    data-product-quick-add=""
    type="button"
    onClick={(event) => {
      // A mouse click leaves the button focused, and the cart drawer hands
      // that focus back when it closes — with Escape, the bar would then
      // stay out on a card nobody points at. A keyboard activation (`detail`
      // is 0) keeps its focus: it needs it back.
      if (event.detail > 0) event.currentTarget.blur();
      onClick();
    }}
    className={cn(
      // Parked under the frame, which clips it. Where nothing hovers it is a
      // square in the corner, always there and clear of the photo.
      "absolute inset-x-1.5 bottom-1.5 z-10 h-11",
      "translate-y-[calc(100%+0.375rem)] pointer-coarse:translate-y-0",
      "pointer-coarse:inset-x-auto pointer-coarse:end-0 pointer-coarse:bottom-0 pointer-coarse:size-11 pointer-coarse:px-0",
      // Shown on hover and on keyboard focus only: `:focus-within` would keep
      // it out after a click, once the cart drawer hands the focus back.
      "group-hover:translate-y-0 focus-visible:translate-y-0 group-has-[a:focus-visible]:translate-y-0",
      className,
    )}
  >
    <BagPlusIcon className="size-4 pointer-coarse:size-5.5" />
    <span className="pointer-coarse:sr-only">{label}</span>
  </Button>
);
