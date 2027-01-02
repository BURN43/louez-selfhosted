"use client";

import Link from "next/link";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ChevronRightIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { parseAsStringLiteral, useQueryState } from "nuqs";

import {
  SERVICE_REQUEST_KEPT_MONTHS,
  SERVICE_REQUEST_STATUSES,
} from "@louez/api/contracts/service-requests";
import { Button, Skeleton } from "@louez/ui";
import {
  PageHeader,
  PageHeaderContent,
  PageHeaderDescription,
  PageHeaderTitle,
} from "@louez/ui/components/page-header";
import { SegmentedControl, SegmentedControlItem } from "@louez/ui/components/segmented-control";
import { ServiceLineIcon } from "@louez/ui/icons";

import { DashboardEmptyState } from "@/components/dashboard/shared/dashboard-empty-state";
import { orpc } from "@/lib/orpc/react";

import { useRequestDates } from "./use-request-dates";

/** Who asked for an offer: new, being worked on, done. */
export const RequestsPageContent = ({ timezone }: { timezone: string }) => {
  const t = useTranslations("dashboard.serviceRequests");
  const { receivedAt, wishedFor } = useRequestDates(timezone);
  const [status, setStatus] = useQueryState(
    "status",
    parseAsStringLiteral(SERVICE_REQUEST_STATUSES).withDefault("new"),
  );
  const { data: counts } = useQuery(orpc.dashboard.serviceRequests.count.queryOptions());
  const requests = useInfiniteQuery(
    orpc.dashboard.serviceRequests.list.infiniteOptions({
      input: (cursor: string | undefined) => ({ status, cursor }),
      initialPageParam: undefined,
      getNextPageParam: (page) => page.nextCursor ?? undefined,
    }),
  );
  const items = requests.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <div className="mx-auto max-w-4xl space-y-xl">
      <PageHeader>
        <PageHeaderContent>
          <PageHeaderTitle>{t("title")}</PageHeaderTitle>
          <PageHeaderDescription>{t("description")}</PageHeaderDescription>
        </PageHeaderContent>
      </PageHeader>

      <SegmentedControl
        aria-label={t("status")}
        value={status}
        onValueChange={(value) => void setStatus(value)}
        className="max-sm:grid max-sm:w-full"
      >
        {SERVICE_REQUEST_STATUSES.map((value) => (
          <SegmentedControlItem key={value} value={value} className="max-sm:min-h-11">
            {t(`statuses.${value}`)}
            {counts ? (
              <span className="ms-1.5 tabular-nums opacity-60">{counts[value]}</span>
            ) : null}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>

      {status === "done" ? (
        <p className="text-body-s text-muted-foreground">
          {t("kept", { months: SERVICE_REQUEST_KEPT_MONTHS })}
        </p>
      ) : null}
      {requests.isPending ? <Skeleton className="h-60 w-full corner-l" /> : null}
      {requests.isSuccess && items.length === 0 ? (
        <DashboardEmptyState
          icon={ServiceLineIcon}
          description={t(`empty.${status}`)}
          className="corner-l edge-s"
        />
      ) : null}
      {items.length > 0 ? (
        <ul className="overflow-hidden corner-l edge-s bg-card">
          {items.map((request) => (
            <li key={request.id} className="edge-b-s last:border-b-0">
              <Link
                href={`/dashboard/services/requests/${request.id}`}
                className="flex items-center gap-l px-l py-l hover:bg-muted sm:px-xl"
              >
                <span className="min-w-0 flex-1 space-y-xs">
                  <span className="block truncate text-body-m font-heavy">{request.name}</span>
                  <span className="block truncate text-body-m">
                    {request.services.join(", ") || t("contactMessage")}
                  </span>
                  {request.services.length > 0 ? (
                    <span className="block text-body-s text-muted-foreground">
                      {[request.city, wishedFor(request)].join(" · ")}
                    </span>
                  ) : null}
                </span>
                <span className="shrink-0 text-end text-body-s text-muted-foreground max-sm:hidden">
                  <span className="block tabular-nums">{request.number}</span>
                  {receivedAt(request)}
                </span>
                <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      {requests.hasNextPage ? (
        <Button
          variant="outline"
          className="max-sm:h-11 max-sm:w-full"
          isPending={requests.isFetchingNextPage}
          onClick={() => void requests.fetchNextPage()}
        >
          {t("more")}
        </Button>
      ) : null}
    </div>
  );
};
