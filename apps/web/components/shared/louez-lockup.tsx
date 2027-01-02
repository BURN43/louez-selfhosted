"use client";

import { Logo } from "@louez/ui";

import { cn } from "@/lib/utils";

import { BrandMark, useInstanceBrand } from "./instance-brand-provider";

/**
 * The brand lockup: the symbol and the word, in ink, on one 28px line. The
 * login page wears it at the column's top left, the sidebar at its head.
 * `wordmarkClassName` lets a container drop the word (the sidebar's rail keeps
 * the mark alone); `markClassName` resizes the mark there.
 * A self-hosted instance shows its own symbol and name instead.
 */
export function LouezLockup({
  className,
  markClassName,
  wordmarkClassName,
}: {
  className?: string;
  markClassName?: string;
  wordmarkClassName?: string;
}) {
  const brand = useInstanceBrand();

  return (
    <div
      role="img"
      aria-label={brand?.name ?? "Louez"}
      className={cn("flex h-7 min-w-0 shrink-0 items-center gap-m", className)}
    >
      <BrandMark size={28} className={cn("size-7", markClassName)} />
      {brand ? (
        <span className={cn("min-w-0 truncate text-body-l font-heavy", wordmarkClassName)}>
          {brand.name}
        </span>
      ) : (
        <Logo className={cn("h-5 w-auto", wordmarkClassName)} />
      )}
    </div>
  );
}
