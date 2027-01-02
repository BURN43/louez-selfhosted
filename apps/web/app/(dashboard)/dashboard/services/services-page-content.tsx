"use client";

import { useState } from "react";

import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowDownIcon, ArrowUpIcon, PencilIcon, PlusIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import type { StoreService } from "@louez/api/contracts/store-services";
import { Button, Skeleton, Switch } from "@louez/ui";
import {
  PageHeader,
  PageHeaderActions,
  PageHeaderContent,
  PageHeaderDescription,
  PageHeaderTitle,
} from "@louez/ui/components/page-header";
import { ServiceLineIcon } from "@louez/ui/icons";
import { cn } from "@louez/utils";

import { CategoryIcon } from "@/components/categories/category-icon";
import { DashboardEmptyState } from "@/components/dashboard/shared/dashboard-empty-state";
import { useStorePrimaryColor } from "@/contexts/store-context";
import { orpc } from "@/lib/orpc/react";
import { resolveCategoryIcon } from "@/lib/utils/util.category-icon";

import { PrivacyTextNotice } from "./privacy-text-notice";
import { ServiceAreaCard } from "./service-area-card";
import { ServiceEditorDrawer } from "./service-editor-drawer";
import { useServicesWrite } from "./use-services-write";

/** What the store offers besides its rentals, in the order its customers see it. */
export const ServicesPageContent = ({
  inGermany,
  privacyPassage,
}: {
  inGermany: boolean;
  privacyPassage: string | null;
}) => {
  const t = useTranslations("dashboard.services");
  const primaryColor = useStorePrimaryColor();
  const { data } = useQuery(orpc.dashboard.storeServices.list.queryOptions());
  /** The service in the editor; null for a new one, undefined while it is closed. */
  const [edited, setEdited] = useState<StoreService | null>();
  const setActive = useMutation(
    useServicesWrite(orpc.dashboard.storeServices.setActive.mutationOptions()),
  );
  const reorder = useMutation(
    useServicesWrite(orpc.dashboard.storeServices.reorder.mutationOptions()),
  );

  const items = data?.items ?? [];
  const move = (index: number, by: -1 | 1) => {
    const ids = items.map(({ id }) => id);
    const [moved] = ids.splice(index, 1);
    if (moved) reorder.mutate({ ids: ids.toSpliced(index + by, 0, moved) });
  };
  const add = (
    <Button className="max-sm:h-11" onClick={() => setEdited(null)}>
      <PlusIcon data-slot="icon" />
      {t("add")}
    </Button>
  );

  return (
    <div className="mx-auto max-w-4xl space-y-xxl">
      <PageHeader>
        <PageHeaderContent>
          <PageHeaderTitle>{t("title")}</PageHeaderTitle>
          <PageHeaderDescription>{t("description")}</PageHeaderDescription>
        </PageHeaderContent>
        {items.length > 0 ? <PageHeaderActions>{add}</PageHeaderActions> : null}
      </PageHeader>

      {privacyPassage && items.some(({ isActive }) => isActive) ? (
        <PrivacyTextNotice passage={privacyPassage} />
      ) : null}
      {!data ? <Skeleton className="h-60 w-full corner-l" /> : null}
      {data && items.length === 0 ? (
        <DashboardEmptyState
          icon={ServiceLineIcon}
          title={t("emptyTitle")}
          description={t("empty")}
          action={add}
          className="corner-l edge-s"
        />
      ) : null}
      {items.length > 0 ? (
        <ul className="overflow-hidden corner-l edge-s bg-card">
          {items.map((service, index) => (
            <li
              key={service.id}
              className="flex items-center gap-m edge-b-s px-l py-m last:border-b-0 sm:gap-l sm:px-xl"
            >
              <div className="-ms-s flex shrink-0 max-sm:flex-col">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t("moveUp", { name: service.name })}
                  disabled={index === 0 || reorder.isPending}
                  onClick={() => move(index, -1)}
                >
                  <ArrowUpIcon />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t("moveDown", { name: service.name })}
                  disabled={index === items.length - 1 || reorder.isPending}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDownIcon />
                </Button>
              </div>
              <button
                type="button"
                onClick={() => setEdited(service)}
                className="group flex min-h-14 min-w-0 flex-1 items-center gap-l text-start"
              >
                <CategoryIcon
                  icon={resolveCategoryIcon(service)}
                  color={primaryColor}
                  className={cn("size-10 shrink-0", !service.isActive && "opacity-40")}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body-m font-heavy group-hover:underline">
                    {service.name}
                  </span>
                  <span className="line-clamp-1 text-body-s text-muted-foreground">
                    {service.isActive ? service.description : t("hidden")}
                  </span>
                </span>
                <PencilIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              </button>
              <Switch
                aria-label={t("visible", { name: service.name })}
                checked={service.isActive}
                disabled={setActive.isPending}
                onCheckedChange={(isActive) => setActive.mutate({ id: service.id, isActive })}
              />
            </li>
          ))}
        </ul>
      ) : null}
      {data && items.length > 0 ? <ServiceAreaCard saved={data.serviceArea} /> : null}

      <ServiceEditorDrawer
        key={edited === undefined ? "closed" : (edited?.id ?? "new")}
        open={edited !== undefined}
        service={edited ?? null}
        inGermany={inGermany}
        onClose={() => setEdited(undefined)}
      />
    </div>
  );
};
