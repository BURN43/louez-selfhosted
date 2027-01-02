"use client";

import { cn } from "@louez/utils";

import { StorefrontLink } from "@/components/storefront/ui/storefront-link";

interface StoreLogoProps {
  storeName: string;
  logoUrl?: string | null;
  /** Store-relative home href; the marketplace keeps its channel param. */
  href?: string;
  className?: string;
  prefetch?: boolean;
  onClick?: () => void;
}

/** Logo (or the store name, on two lines at most) linking home; 44 px tall so it is a real target. */
export const StoreLogo = ({
  storeName,
  logoUrl,
  href = "/",
  className,
  prefetch,
  onClick,
}: StoreLogoProps) => (
  <StorefrontLink
    href={href}
    prefetch={prefetch}
    onClick={onClick}
    aria-label={storeName}
    className={cn("flex min-h-11 min-w-0 items-center", className)}
  >
    {logoUrl ? (
      <img
        src={logoUrl}
        alt={storeName}
        className="h-auto max-h-11 w-auto max-w-24 object-contain object-left lg:max-h-15 lg:max-w-33"
      />
    ) : (
      <span className="storefront-heading line-clamp-2 text-body-l lg:max-w-72 lg:text-body-xl">
        {storeName}
      </span>
    )}
  </StorefrontLink>
);
