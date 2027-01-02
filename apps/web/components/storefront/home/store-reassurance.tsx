import { useTranslations } from "next-intl";

import { cn } from "@louez/utils";

import type { StoreReassuranceKey } from "@/lib/utils/util.store-reassurance";

import { STORE_REASSURANCE_ICONS } from "./store-reassurance.constants";

interface StoreReassuranceProps {
  items: StoreReassuranceKey[];
  className?: string;
}

/** What the store actually offers, derived from its settings, one short line each. */
export const StoreReassurance = ({ items, className }: StoreReassuranceProps) => {
  const t = useTranslations("storefront.hero");

  if (items.length === 0) return null;

  return (
    <ul
      className={cn("flex flex-wrap items-center gap-x-xxl gap-y-m text-body-m", className)}
      data-slot="store-reassurance"
    >
      {items.map((key) => {
        const Icon = STORE_REASSURANCE_ICONS[key];
        return (
          <li key={key} className="inline-flex items-center gap-s">
            <Icon aria-hidden className="size-4 shrink-0" />
            {t(key)}
          </li>
        );
      })}
    </ul>
  );
};
