"use client";

import { useState, type ComponentType, type ReactNode } from "react";

import Link from "next/link";

import { useQuery } from "@tanstack/react-query";

import { Lock, PackagePlus, Plus, Share2, UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";

import { Badge, Drawer, DrawerPopup, DrawerTitle, useSidebar } from "@louez/ui";
import {
  CustomersLineIcon,
  HomeLineIcon,
  MenuLineIcon,
  ReservationsLineIcon,
} from "@louez/ui/icons";
import { cn } from "@louez/utils";

import { aiCreditsAlert } from "@/components/dashboard/ai-credits/util.ai-credits";
import {
  useDashboardPathname,
  useDashboardRouter,
} from "@/components/dashboard/dashboard-local-navigation";
import { RESERVATIONS_NAV_HREF } from "@/components/dashboard/util.navigation-active";
import { UpgradeModal } from "@/components/dashboard/upgrade-modal";
import { useReservationPolling } from "@/contexts/reservation-polling-context";
import { useStoreShare } from "@/contexts/store-share-context";
import { useSaveBarVisible } from "@/hooks/use-save-bar";
import { useMobileTabBarHidden } from "@/hooks/use-mobile-tab-bar-hidden";
import { aiCreditsQueries } from "@/lib/queries/ai-credits.queries";

import type { LimitStatus } from "@/lib/plan-limits";

/**
 * The phone's version of the sidebar: the three places one goes back to all
 * day, the create button, and "Menu" for the rest. "Menu" opens the sidebar
 * itself (as a bottom sheet), so every entry, badge and nudge it carries stays
 * one tap away without a second copy to keep in sync.
 *
 * It is hidden from `md` up with CSS rather than `useIsMobile`, so the first
 * paint is already right. The `data-mobile-tabbar` attribute switches on
 * `--dashboard-tabbar-h` (globals.css), which the fixed bottom bars of the
 * dashboard use to sit above it.
 */

const TABS = [
  { key: "home", href: "/dashboard", search: "", icon: HomeLineIcon },
  // The last view used, like the sidebar entry (see RESERVATIONS_NAV_HREF).
  {
    key: "reservations",
    href: RESERVATIONS_NAV_HREF,
    // A phone starts on the days to come; the calendar is a choice there.
    search: "?view=list",
    icon: ReservationsLineIcon,
  },
  { key: "customers", href: "/dashboard/customers", search: "", icon: CustomersLineIcon },
] as const;

/**
 * Creation forms end on their own bar (Create, Cancel): one bar at the bottom,
 * the useful one. Product and customer pages keep the tab bar.
 */
const FORM_PATHS = new Set(["/dashboard/products/new", "/dashboard/customers/new"]);

const isActivePath = (pathname: string, href: string) =>
  href === "/dashboard"
    ? pathname === "/dashboard"
    : pathname === href || pathname.startsWith(`${href}/`);

/** A line icon over its name, in stone at rest; the one you are on in ink and bold. */
const tabClassName = cn(
  "flex min-w-0 flex-col items-center justify-center gap-xs px-xxs",
  "text-muted-foreground outline-hidden data-active:text-foreground",
  "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
);

const TabIcon = ({ icon: Icon }: { icon: ComponentType<{ className?: string }> }) => (
  <Icon className="size-6 shrink-0" />
);

const TabLabel = ({ active, children }: { active: boolean; children: ReactNode }) => (
  <span
    className={cn(
      // Long names narrow before they are cut.
      "max-w-full truncate text-body-s leading-tight max-[22.5rem]:[font-stretch:85%]",
      active && "font-semibold",
    )}
  >
    {children}
  </span>
);

export const MobileTabBar = ({ reservationLimits }: { reservationLimits: LimitStatus }) => {
  const t = useTranslations("dashboard");
  const pathname = useDashboardPathname();
  const router = useDashboardRouter();
  const { openMobile, setOpenMobile } = useSidebar();
  const { pendingCount } = useReservationPolling();
  const share = useStoreShare();
  const [createOpen, setCreateOpen] = useState(false);
  // Unsaved changes are saved or dropped before going elsewhere: the save bar
  // takes the bar's place instead of piling on top of it.
  // A page whose own action bar is the useful one hides it the same way.
  const pageHidesTabBar = useMobileTabBarHidden();
  const saveBarVisible = useSaveBarVisible() || pageHidesTabBar || FORM_PATHS.has(pathname);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const isAtReservationLimit = reservationLimits.isAtLimit;
  // The sidebar's "credits running low" dot, relayed on Menu (which opens it).
  const creditsAlert = aiCreditsAlert(useQuery(aiCreditsQueries.balance()).data) !== null;

  // Any page that is not one of the three tabs lives in "Menu": lighting it
  // up tells you where you are now that there is no breadcrumb of tabs.
  const onTab = TABS.some((tab) => isActivePath(pathname, tab.href));
  const menuActive = openMobile || !onTab;
  const activeKey = menuActive
    ? "menu"
    : (TABS.find((tab) => isActivePath(pathname, tab.href))?.key ?? "home");

  const handleCreateReservation = () => {
    setCreateOpen(false);
    if (isAtReservationLimit) {
      setShowUpgradeModal(true);
      return;
    }
    router.push("/dashboard/reservations/new?source=dashboard_header");
  };

  // The sheet's choices: white pills with the hairline on the stone sheet.
  const createItem =
    "flex min-h-12 w-full items-center gap-l corner-full bg-card px-xl text-left text-body-m font-medium shadow-hairline outline-hidden transition-colors focus-visible:ring-ring focus-visible:ring-2 active:bg-accent [&>svg]:size-5 [&>svg]:shrink-0 [&>svg]:text-muted-foreground";

  return (
    <>
      <nav
        // Without the attribute `--dashboard-tabbar-h` falls back to 0, so the
        // save bar and the page's bottom padding drop to the screen's edge.
        data-mobile-tabbar={saveBarVisible ? undefined : ""}
        hidden={saveBarVisible}
        aria-label={t("navigation.menu")}
        className="fixed inset-x-0 bottom-0 z-30 edge-t-s border-border bg-background pb-[env(safe-area-inset-bottom,0px)] md:hidden"
      >
        <div className="grid h-16 grid-cols-5 items-stretch">
          {TABS.slice(0, 2).map((tab) => {
            const active = activeKey === tab.key;
            return (
              <Link
                key={tab.key}
                href={`${tab.href}${tab.search}`}
                aria-current={isActivePath(pathname, tab.href) ? "page" : undefined}
                data-active={active || undefined}
                className={tabClassName}
              >
                <span className="relative">
                  <TabIcon icon={tab.icon} />
                  {tab.key === "reservations" && pendingCount > 0 && (
                    <Badge
                      size="count"
                      variant="notification"
                      className="absolute -top-1.5 left-[calc(100%-7px)] bg-foreground text-background"
                    >
                      {pendingCount}
                      <span className="sr-only">
                        {t("sidebar.pendingRequests", { count: pendingCount })}
                      </span>
                    </Badge>
                  )}
                </span>
                <TabLabel active={active}>{t(`navigation.${tab.key}`)}</TabLabel>
              </Link>
            );
          })}

          <div className="flex items-center justify-center">
            <button
              type="button"
              aria-label={t("headerMenu.create")}
              aria-haspopup="dialog"
              aria-expanded={createOpen}
              onClick={() => setCreateOpen(true)}
              className="flex size-13 items-center justify-center corner-s bg-foreground text-background outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              <Plus className="size-6" strokeWidth={2} />
            </button>
          </div>

          {TABS.slice(2).map((tab) => {
            const active = activeKey === tab.key;
            return (
              <Link
                key={tab.key}
                href={`${tab.href}${tab.search}`}
                aria-current={isActivePath(pathname, tab.href) ? "page" : undefined}
                data-active={active || undefined}
                className={tabClassName}
              >
                <TabIcon icon={tab.icon} />
                <TabLabel active={active}>{t(`navigation.${tab.key}`)}</TabLabel>
              </Link>
            );
          })}

          <button
            type="button"
            aria-haspopup="dialog"
            aria-expanded={openMobile}
            data-active={menuActive || undefined}
            onClick={() => setOpenMobile(true)}
            className={tabClassName}
          >
            <span className="relative">
              <TabIcon icon={MenuLineIcon} />
              {creditsAlert && (
                <Badge
                  aria-hidden
                  dot
                  size="count"
                  variant="notification"
                  className="absolute -top-0.5 -right-0.5"
                />
              )}
            </span>
            <TabLabel active={menuActive}>{t("navigation.menu")}</TabLabel>
            {creditsAlert && <span className="sr-only">{t("sidebar.aiCreditsLow")}</span>}
          </button>
        </div>
      </nav>

      {/* The ⌄ menu of the desktop "Nouvelle réservation" button, same entries
          in the same order, as a sheet a thumb can reach. */}
      <Drawer open={createOpen} onOpenChange={setCreateOpen} position="bottom">
        <DrawerPopup
          showHandle={false}
          className="bg-sidebar after:bg-sidebar corner-t-xl edge-t-none px-l pt-m pb-[calc(env(safe-area-inset-bottom,0px)+--spacing(6))] md:hidden"
        >
          <span aria-hidden className="bg-border mx-auto mb-l h-1.5 w-9 corner-full" />
          <DrawerTitle className="px-s pb-m text-body-m font-heavy">
            {t("headerMenu.create")}
          </DrawerTitle>
          <div className="grid gap-xs">
            <button
              type="button"
              onClick={handleCreateReservation}
              className={cn(
                createItem,
                // The main action: the ink pill, as in the desktop header.
                !isAtReservationLimit &&
                  "bg-primary text-primary-foreground active:bg-primary-hover shadow-none [&>svg]:text-primary-foreground",
              )}
            >
              {isAtReservationLimit ? <Lock /> : <Plus />}
              {t("sidebar.newReservation")}
            </button>
            <Link
              href="/dashboard/products/new"
              onClick={() => setCreateOpen(false)}
              className={createItem}
            >
              <PackagePlus />
              {t("headerMenu.newProduct")}
            </Link>
            <Link
              href="/dashboard/customers/new"
              onClick={() => setCreateOpen(false)}
              className={createItem}
            >
              <UserPlus />
              {t("headerMenu.newCustomer")}
            </Link>
            {share.url && (
              <>
                <span aria-hidden className="bg-border mx-m my-xs h-px" />
                <button
                  type="button"
                  onClick={() => {
                    setCreateOpen(false);
                    share.open();
                  }}
                  className={createItem}
                >
                  <Share2 />
                  {t("headerMenu.shareStore")}
                </button>
              </>
            )}
          </div>
        </DrawerPopup>
      </Drawer>

      <UpgradeModal
        open={showUpgradeModal}
        onOpenChange={setShowUpgradeModal}
        limitType="reservations"
        currentCount={reservationLimits.current}
        limit={reservationLimits.limit || 10}
      />
    </>
  );
};
