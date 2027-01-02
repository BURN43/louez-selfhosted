"use client";

import { type ReactNode, useCallback, useLayoutEffect, useState } from "react";

import { useTranslations } from "next-intl";

import { Settings2 } from "lucide-react";

import { Badge, Button, Tabs, TabsList, TabsTab } from "@louez/ui";
import { cn } from "@louez/utils";

import { ProductForm } from "../../product-form";
import { getStockOption } from "../../utils/util.product-kind-choices";
import { useProductDetailTab } from "../hooks/use-product-detail-tab";
import { ProductStockModeSummary } from "./product-stock-mode-summary";
import { FLAT_TAB_SECTIONS, HIDE_FORM_SECTION_TITLES } from "./product-detail-tabs.constants";
import {
  phoneProductTab,
  PRODUCT_DETAIL_TABS,
  PRODUCT_PHONE_TABS,
  type ProductDetailTab,
  type ProductPhoneTab,
  tabFromHash,
  wideProductTab,
} from "./util.product-detail-tab";
import type {
  ProductFormProps,
  ProductFormSectionKey,
} from "@/app/(dashboard)/dashboard/products/types";

const FLAT_SECTIONS = [
  "space-y-[calc(var(--space-xxl)*4/3)]",
  "[&_[data-slot=card]]:corner-zero [&_[data-slot=card]]:bg-transparent [&_[data-slot=card]]:shadow-none",
  // A card's edge is an `!important` (globals.css, `.theme-lagon … .shadow-card`),
  // and in development the Graphical editor paints every card's fill, edge
  // and corner as `!important` too: only important utilities (layered, they
  // win) take them off the sections' own cards.
  "[&_[id^=section-]>[data-slot=card]]:corner-zero! [&_[id^=section-]>[data-slot=card]]:bg-transparent! [&_[id^=section-]>[data-slot=card]]:shadow-none!",
  "[&_[data-slot=card-header]]:[--card-padding:0px] [&_[data-slot=card-panel]]:[--card-padding:0px] [&_[data-slot=card-footer]]:[--card-padding:0px]",
  "[&_[data-slot=card-number]]:hidden",
].join(" ");

interface ProductDetailTabsProps {
  /** With the product, keys the tab it was last left on. */
  storeId: string;
  productId: string;
  /** The Réservations tab: planning and what goes with it. */
  reservations: ReactNode;
  /** The units' activity, for a product that tracks them, under its inventory. */
  history: ReactNode | null;
  /** How many units the inventory lists, beside its name in the switch. */
  inventoryCount: number;
  /**
   * A product tracking units opens Stock on its inventory (live statuses,
   * service actions); the « Inventaire | Gérer le stock » switch goes from one
   * to the other. Other products show the stock card directly: its counter
   * is the inventory.
   */
  inventory: ReactNode | null;
  /** The product's figures and its dates: a tab on a phone, where the header has no room. */
  figures: ReactNode;
  /** The product form, edited in place one card per tab. */
  formProps: ProductFormProps;
}

/**
 * The product page's tabs, full width. Réservations first (what one comes to
 * see on a rented product), then the form's own cards — Produit,
 * Tarification, Stock, Accessoires — edited in place: one form behind all of
 * them, so a change survives a tab switch and one bar saves it. The open
 * tab is in the URL (`?tab=`) and remembered per product
 * (`useProductDetailTab`).
 */
export const ProductDetailTabs = ({
  storeId,
  productId,
  reservations,
  history,
  inventory,
  inventoryCount,
  figures,
  formProps,
}: ProductDetailTabsProps) => {
  const t = useTranslations("dashboard.products");
  const [openTab, setTab, namedTab] = useProductDetailTab({ storeId, productId });
  // Both layouts are in the page and CSS shows one of them, so the server
  // renders a phone's page too. They differ on two points: a phone edits on one
  // page, photos first, and has a tab for the figures.
  const tab = wideProductTab(openTab);
  const phoneTab = phoneProductTab(namedTab);
  const [editingStock, setEditingStock] = useState(false);

  const go = useCallback(
    (next: ProductDetailTab, nextEditingStock = false) => {
      setTab(next);
      setEditingStock(nextEditingStock);
    },
    [setTab],
  );

  // Older links name the tab by fragment (`#section-pricing`, the stock
  // editor's `#section-stock`): it opens that tab, then leaves the URL to
  // `?tab=`, so a later reload does not reopen the fragment's tab. Before
  // paint, so such a link does not show another tab first.
  useLayoutEffect(() => {
    const sync = () => {
      const fromHash = tabFromHash(window.location.hash);
      if (!fromHash) return;
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname + window.location.search,
      );
      go(fromHash.tab, fromHash.editingStock);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [go]);

  const labels: Record<(typeof PRODUCT_DETAIL_TABS)[number], string> = {
    reservations: t("detail.reservations.title"),
    product: t("form.productSection"),
    pricing: t("form.pricing"),
    stock: t("form.stock"),
    accessories: t("form.accessories"),
  };
  const phoneLabels: Record<ProductPhoneTab, string> = {
    edit: t("detail.phone.edit"),
    stock: t("form.stock"),
    reservations: t("detail.reservations.title"),
    figures: t("detail.phone.figures"),
  };
  /** Hides a block in the layout whose tab is another one. */
  const shownOn = (wide: boolean, phone: boolean) =>
    cn(!wide && "md:hidden", !phone && "max-md:hidden");

  // A product tracking units: Stock shows its inventory, then its units'
  // activity; « Gérer le stock » opens the stock card in a dialog over them.
  const tracksInventory = inventory !== null;
  // Under the inventory the form keeps Stock open: its stock card lives in
  // the dialog, so what shows is the product's delivery mode, reachable on
  // every product (production showed it on every edit page).
  const visibleSection = tab === "reservations" ? null : (tab as ProductFormSectionKey);

  return (
    <div className="space-y-xl max-md:space-y-zero sm:space-y-l">
      {/* The tab strip scrolls sideways on a phone rather than wrapping.
          One well around every tab, as the reservations' view switch under
          it (`TabsList` default variant): the well's edge, not the first
          tab's own pill, sits on the content's left edge, whichever tab is
          open. The active tab is the pill inside it, concentric. */}
      <div
        role="group"
        aria-label={t("detail.phone.edit")}
        className="-mx-(--dashboard-gutter) flex justify-between gap-s overflow-x-auto edge-b-s border-border px-(--dashboard-gutter) [scrollbar-width:none] md:hidden"
      >
        {PRODUCT_PHONE_TABS.map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={key === phoneTab}
            data-phone-tab={key}
            onClick={() => go(key === "edit" ? "product" : key)}
            className="h-12 shrink-0 border-b-3 border-transparent text-body-l text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-foreground aria-pressed:font-semibold aria-pressed:text-foreground max-[22.5rem]:text-body-m"
          >
            {phoneLabels[key]}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto max-md:hidden">
        <Tabs value={tab} onValueChange={(value) => go(value as ProductDetailTab)}>
          <TabsList>
            {PRODUCT_DETAIL_TABS.map((key) => (
              <TabsTab key={key} value={key} className="grow-0 px-l! pointer-coarse:h-11">
                {labels[key]}
              </TabsTab>
            ))}
          </TabsList>
        </Tabs>
      </div>

      {/* The figures live in the header, read on every tab. In the tabs, the
          sections are the tab's content, not cards of a form: no frame, no
          fill, no inner padding, no step numbers (they belong to the creation
          flow), and no title repeating the tab's name. What sits inside them
          keeps its own frames. No card around the tab either: its content
          sits on the page, on the tabs' left edge, across the page's whole
          width. */}
      <div className={cn("min-w-0", phoneTab !== "edit" && "max-md:pt-xl")}>
        <div className={cn("md:hidden", phoneTab !== "figures" && "hidden")}>{figures}</div>

        <div
          className={cn(
            FLAT_TAB_SECTIONS,
            shownOn(tab === "reservations", phoneTab === "reservations"),
          )}
        >
          {reservations}
        </div>

        <div className={cn(FLAT_SECTIONS, HIDE_FORM_SECTION_TITLES)}>
          {tracksInventory ? (
            <div className={cn("space-y-xxl", shownOn(tab === "stock", phoneTab === "stock"))}>
              {/* How the stock is followed first: the inventory reads by it. */}
              <ProductStockModeSummary
                option={getStockOption({
                  stockKind: formProps.product?.stockKind ?? undefined,
                  trackUnits: formProps.product?.trackUnits,
                })}
                action={
                  <Button variant="outline" onClick={() => go("stock", true)}>
                    <Settings2 data-slot="icon" className="size-4" />
                    {t("detail.inventory.manageStock")}
                  </Button>
                }
              />
              <section className="space-y-l" aria-labelledby="product-inventory-title">
                <h2
                  id="product-inventory-title"
                  className="flex items-center gap-m text-body-l font-heavy"
                >
                  {t("detail.inventory.title")}
                  <Badge variant="secondary" size="sm" className="tabular-nums">
                    {inventoryCount}
                  </Badge>
                </h2>
                {inventory}
              </section>
            </div>
          ) : null}

          {/* Keyed by product, as before: going from one product's page to
              another's starts its form afresh, never on the last one's values. */}
          <ProductForm
            key={productId}
            {...formProps}
            visibleSection={visibleSection}
            phoneView={phoneTab === "edit" || phoneTab === "stock" ? phoneTab : null}
            onRevealField={(place) =>
              place === "delivery"
                ? go("stock")
                : go(place, place === "stock" && inventory !== null)
            }
            stockDialog={
              inventory !== null
                ? {
                    open: openTab === "stock" && editingStock,
                    onOpenChange: (open) => go("stock", open),
                  }
                : undefined
            }
          />

          {/* The units' activity last: long, it would push the delivery mode
              out of reach. */}
          {tracksInventory && history ? (
            <div className={shownOn(tab === "stock", phoneTab === "figures")}>{history}</div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
