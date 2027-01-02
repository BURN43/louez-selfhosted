import { getTranslations } from "next-intl/server";

import { Button } from "@louez/ui";
import { PackageIcon } from "@louez/ui/icons";

import { HomePriceList } from "@/components/storefront/home/home-price-list";
import { HomeSection } from "@/components/storefront/home/home-section";
import { EmptyState } from "@/components/storefront/ui/empty-state";
import { StorefrontLink } from "@/components/storefront/ui/storefront-link";
import type { StorefrontCatalogProduct } from "@/lib/storefront/storefront.types";

interface HomeInventoryProps {
  products: StorefrontCatalogProduct[];
}

/** What the store rents and for how much: its first products. */
export const HomeInventory = async ({ products }: HomeInventoryProps) => {
  const t = await getTranslations("storefront");

  return (
    <HomeSection title={t("home.pricesTitle")} className="pb-10 lg:pb-16">
      {products.length > 0 ? (
        <HomePriceList products={products} />
      ) : (
        <EmptyState
          icon={<PackageIcon />}
          title={t("home.noProducts")}
          action={
            <Button variant="outline" render={<StorefrontLink href="/contact" />}>
              {t("footer.contact")}
            </Button>
          }
          tone="card"
        />
      )}
    </HomeSection>
  );
};
