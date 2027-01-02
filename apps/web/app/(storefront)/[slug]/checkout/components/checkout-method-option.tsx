"use client";

import { Radio } from "@louez/ui";
import { radioCardVariants } from "@louez/ui/components/radio-card";
import { cn } from "@louez/utils";

/** What an option costs, as its label says it: an amount, a rate, a distance offered, "Free". */
export interface CheckoutOptionPrice {
  label: string;
  isFree: boolean;
}

interface CheckoutMethodOptionProps {
  /** Radio value inside the enclosing `RadioGroup`. */
  value: string;
  label: string;
  /** What the option costs, shown beside the label. */
  price: string;
  /** Free options get the success colour, priced ones stay neutral. */
  isFree?: boolean;
  isSelected: boolean;
  isDisabled?: boolean;
}

/**
 * One way to receive or return the equipment, carrying its own price so the
 * cost of each option is legible before it is chosen rather than after.
 *
 * Drawn with the pill recipe of `RadioCard` (the checked one in ink, keyboard
 * focus ringed; the storefront squares its corners). The enclosing group is a plain `RadioGroup`
 * owned by the callers, so the recipe is applied here rather than through
 * `RadioCardGroup`'s context. Full-width rows on phones, side by side from `sm`.
 */
export const CheckoutMethodOption = ({
  value,
  label,
  price,
  isFree = false,
  isSelected,
  isDisabled = false,
}: CheckoutMethodOptionProps) => (
  <label
    data-checkout-method={value}
    data-slot="radio-card"
    data-density="pill"
    className={cn(
      radioCardVariants({ density: "pill" }),
      "w-full justify-between gap-m font-medium motion-reduce:transition-none",
      "max-sm:corner-l max-sm:py-l",
      "sm:w-auto sm:justify-start sm:pe-s sm:text-body-s",
    )}
  >
    <span className="sr-only">
      <Radio value={value} disabled={isDisabled} />
    </span>
    {label}
    <span
      className={cn(
        "corner-s px-m py-xxs text-body-s font-heavy tabular-nums",
        isSelected
          ? isFree
            ? "bg-success/25 text-primary-foreground"
            : "bg-primary-foreground/20 text-primary-foreground"
          : isFree
            ? "bg-success/15 text-success"
            : "bg-muted text-muted-foreground",
      )}
    >
      {price}
    </span>
  </label>
);
