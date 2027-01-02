"use client";

import { createContext, useContext } from "react";

import { LogoIcon } from "@louez/ui";
import { cn } from "@louez/utils";

import type { InstanceBrand } from "@/lib/instance-brand";

const InstanceBrandContext = createContext<InstanceBrand | null>(null);

export const InstanceBrandProvider = ({
  brand,
  children,
}: {
  brand: InstanceBrand | null;
  children: React.ReactNode;
}) => <InstanceBrandContext.Provider value={brand}>{children}</InstanceBrandContext.Provider>;

/** The operator's brand on a self-hosted instance; null where Louez's own mark stays. */
export const useInstanceBrand = (): InstanceBrand | null => useContext(InstanceBrandContext);

/**
 * The app's mark: the instance's symbol, its name's first letter without one, Louez's
 * mark elsewhere. `className` sizes it.
 */
export const BrandMark = ({ className, size }: { className?: string; size?: number }) => {
  const brand = useInstanceBrand();
  if (!brand) return <LogoIcon size={size} className={className} />;
  if (brand.markUrl) {
    // A plain img: the logo may sit on any storage host, and it is tiny.
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={brand.markUrl}
        alt=""
        className={cn("shrink-0 corner-s object-contain", className)}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center corner-s bg-foreground text-body-m font-heavy text-background uppercase",
        className,
      )}
    >
      {Array.from(brand.name)[0]}
    </span>
  );
};
