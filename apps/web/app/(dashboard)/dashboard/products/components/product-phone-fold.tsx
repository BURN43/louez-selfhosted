"use client";

import { ChevronRight } from "lucide-react";

import { cn } from "@louez/utils";

/** A part of the product form folded away on a phone: one tall row opens it. Not there from `md`. */
export const ProductPhoneFold = ({
  label,
  controls,
  open,
  onToggle,
  className,
}: {
  label: string;
  /** The id of what the row opens. */
  controls: string;
  open: boolean;
  onToggle: () => void;
  className?: string;
}) => (
  <button
    type="button"
    aria-expanded={open}
    aria-controls={controls}
    onClick={onToggle}
    data-phone-fold={controls}
    className={cn(
      "flex min-h-14 w-full items-center justify-between gap-m edge-t-s border-border py-m text-start text-body-l outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden",
      className,
    )}
  >
    {label}
    <ChevronRight aria-hidden className={cn("size-5 shrink-0", open && "rotate-90")} />
  </button>
);
