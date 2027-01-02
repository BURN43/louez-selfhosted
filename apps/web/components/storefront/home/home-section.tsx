import { type ReactNode, useId } from "react";

import { cn } from "@louez/utils";

import { StorefrontSection } from "@/components/storefront/ui/storefront-section";

interface HomeSectionProps {
  title: string;
  className?: string;
  children: ReactNode;
}

/** A titled block of the home page. */
export const HomeSection = ({ title, className, children }: HomeSectionProps) => {
  const id = useId();

  return (
    <StorefrontSection
      aria-labelledby={id}
      spacing="none"
      className={cn("pt-9 lg:pt-14", className)}
    >
      <h2
        id={id}
        className="mb-4 text-2xl leading-[1.2] font-heavy tracking-[-0.015em] lg:mb-5.5 lg:text-3xl"
      >
        {title}
      </h2>
      {children}
    </StorefrontSection>
  );
};
