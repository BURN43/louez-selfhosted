"use client";

import { SearchIcon, XIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@louez/utils";

import { RentalPeriodPicker } from "@/components/storefront/date-picker/rental-period-picker";
import type { RentalPeriodValue } from "@/components/storefront/date-picker/core/types";
import type { RentalPeriodRules } from "@/lib/utils/util.rental-period";

interface HeaderSearchCapsuleViewProps {
  rules: RentalPeriodRules;
  className?: string;
  /** The visitor just asked for the search: its field takes the keyboard. */
  autoFocus?: boolean;
  query: string;
  period: RentalPeriodValue | null;
  onQueryChange: (value: string) => void;
  onClear: () => void;
  onSubmit: () => void;
  onPeriodChange: (value: RentalPeriodValue) => void;
}

const focusOnMount = (input: HTMLInputElement | null) => input?.focus();

/** Shared search and date controls, independent of routing and cart storage. */
export const HeaderSearchCapsuleView = ({
  rules,
  className,
  autoFocus = false,
  query,
  period,
  onQueryChange,
  onClear,
  onSubmit,
  onPeriodChange,
}: HeaderSearchCapsuleViewProps) => {
  const t = useTranslations("storefront.catalog");

  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
      className={cn(
        "@container/header-search flex h-13 w-full items-stretch corner-s edge-s border-input bg-background",
        className,
      )}
      data-slot="header-search-capsule"
    >
      <div className="flex min-w-0 flex-1 items-center gap-xs ps-l has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-ring">
        <input
          ref={autoFocus ? focusOnMount : undefined}
          type="text"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          aria-label={t("search")}
          placeholder={t("searchPlaceholder")}
          enterKeyHint="search"
          className="h-full min-w-0 flex-1 bg-transparent text-body-m outline-none placeholder:text-muted-foreground"
        />
        {query ? (
          <button
            type="button"
            onClick={onClear}
            aria-label={t("clearSearch")}
            className="flex size-11 shrink-0 items-center justify-center text-muted-foreground hover:text-foreground"
          >
            <XIcon aria-hidden className="size-4" />
          </button>
        ) : null}
      </div>

      <RentalPeriodPicker
        layout="compact"
        value={period}
        rules={rules}
        onChange={onPeriodChange}
        className={cn(
          "h-full max-w-1/2 shrink-0 [&>span]:min-w-0",
          "@max-md/header-search:w-13 @max-md/header-search:px-zero",
          "corner-zero edge-none edge-s-s border-input bg-transparent px-l text-foreground hover:bg-muted pointer-coarse:h-full",
        )}
      />

      <button
        type="submit"
        aria-label={t("search")}
        className="flex w-13 shrink-0 items-center justify-center bg-foreground text-background"
      >
        <SearchIcon aria-hidden className="size-5" />
      </button>
    </form>
  );
};
