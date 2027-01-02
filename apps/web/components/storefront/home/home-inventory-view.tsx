import type { ReactNode } from "react";

import { useTranslations } from "next-intl";

import { SectionHeader } from "@/components/storefront/ui/section-header";
import { StorefrontLink } from "@/components/storefront/ui/storefront-link";
import { StorefrontSection } from "@/components/storefront/ui/storefront-section";

interface HomeInventoryViewProps {
  children: ReactNode;
  linkPrefetch?: boolean;
}

/** Shared home section; its caller supplies the server-backed or local grid. */
export const HomeInventoryView = ({ children, linkPrefetch }: HomeInventoryViewProps) => {
  const t = useTranslations("storefront");

  return (
    <StorefrontSection aria-labelledby="home-inventory-title">
      <SectionHeader
        id="home-inventory-title"
        title={t("home.ourProducts")}
        action={
          <StorefrontLink
            href="/catalog"
            prefetch={linkPrefetch}
            className="inline-flex min-h-11 items-center text-body-m font-medium underline underline-offset-4"
          >
            {t("home.viewAll")}
          </StorefrontLink>
        }
      />
      {children}
    </StorefrontSection>
  );
};
