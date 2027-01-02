import { getTranslations } from "next-intl/server";

import { Button } from "@louez/ui";
import { PackageIcon } from "@louez/ui/icons";

import { HomeInventoryView } from "@/components/storefront/home/home-inventory-view";
import { HomeProductGrid } from "@/components/storefront/home/home-product-grid";
import { ProductShowcase } from "@/components/storefront/home/product-showcase";
import { EmptyState } from "@/components/storefront/ui/empty-state";
import { StorefrontLink } from "@/components/storefront/ui/storefront-link";
import { StorefrontSection } from "@/components/storefront/ui/storefront-section";
import type { HomeInventory as HomeInventoryData } from "@/lib/storefront/home.queries";
import { sanitizeRichTextHtml } from "@/lib/util.rich-text";
import type { RentalPeriodRules } from "@/lib/utils/util.rental-period";

interface HomeInventoryProps {
  inventory: HomeInventoryData;
  rules: RentalPeriodRules;
}

/** What the store rents: one or two products in full, the first eight as cards otherwise. */
export const HomeInventory = async ({ inventory, rules }: HomeInventoryProps) => {
  const t = await getTranslations("storefront");

  if (inventory.kind === "showcase") {
    return (
      <StorefrontSection contentClassName="flex flex-col gap-12 lg:gap-22">
        {inventory.products.map((product) => (
          <ProductShowcase
            key={product.id}
            product={{ ...product, description: sanitizeRichTextHtml(product.description) || null }}
            rules={{ ...rules, pricingMode: product.pricingMode ?? rules.pricingMode }}
            hasBottomBar={inventory.products.length === 1}
          />
        ))}
      </StorefrontSection>
    );
  }

  return (
    <HomeInventoryView>
      {inventory.products.length > 0 ? (
        <HomeProductGrid products={inventory.products} />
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
    </HomeInventoryView>
  );
};
