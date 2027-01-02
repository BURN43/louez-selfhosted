"use client";

import { useEffect, useRef, useState } from "react";

import { useTranslations } from "next-intl";
import { useDebouncedCallback } from "use-debounce";

import {
  Badge,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tabs,
  TabsList,
  TabsTab,
} from "@louez/ui";
import { cn } from "@louez/utils";

import { ACTIVE_FILTER_CONTROL } from "@/components/dashboard/shared/filter-states";
import {
  ListFiltersDrawer,
  ListFiltersSection,
} from "@/components/dashboard/shared/list-filters-drawer";
import {
  PHONE_BUTTON_SHAPE,
  PHONE_OUTLINE_TONE,
} from "@/components/dashboard/phone/util.phone-tones";
import { LIST_CONTROL, ListToolbar } from "@/components/dashboard/shared/list-toolbar";
import { SearchInput } from "@/components/ui/search-input";

import type { ReservationPaymentMethod } from "@louez/api/contracts/reservations";

import { TimelineResetFiltersButton } from "./calendar/timeline-controls";
import { reservationListParsers } from "./reservations-list-query";
import type { ReservationCounts } from "./reservations-types";
import { usePrefetchReservationList, useReservationListState } from "./use-reservation-list";

interface ReservationsFiltersProps {
  counts: ReservationCounts;
  /** Rendered at the end of the search/period row (e.g. display-mode toggle) */
  endSlot?: React.ReactNode;
  /** The phone's view switch, its row shared with the filter button. */
  phoneSwitch?: React.ReactNode;
  /** What else the phone's filter sheet leads to (archive, calendar subscription). */
  phoneLinks?: React.ReactNode;
}

// The quotes have their own tab: they wait on the customer, not on the counter.
const STATUS_KEYS = [
  "all",
  "pending",
  "quote",
  "confirmed",
  "ongoing",
  "completed",
  "cancelled",
] as const;
const PERIOD_KEYS = ["all", "today", "upcoming", "thisWeek", "thisMonth", "overdue"] as const;
// The order the select shows them in: online payments first.
const PAYMENT_METHOD_KEYS = [
  "stripe",
  "cash",
  "card",
  "transfer",
  "check",
  "other",
] as const satisfies readonly ReservationPaymentMethod[];

export const ReservationsFilters = ({
  counts,
  endSlot,
  phoneSwitch,
  phoneLinks,
}: ReservationsFiltersProps) => {
  const t = useTranslations("dashboard.reservations");
  const tTimeline = useTranslations("dashboard.calendar.timeline");
  const [listState, setListState] = useReservationListState();
  const prefetchList = usePrefetchReservationList();
  const currentStatus = listState.status ?? "all";
  const currentPeriod = listState.period ?? "all";
  const currentPaymentMethod = listState.paymentMethod ?? "all";
  const currentSearch = listState.search ?? "";

  // The field answers each keystroke; the URL, and so the list, follows 300 ms
  // after the last one. `pushedSearchRef` is the last term sent there: a URL
  // search that differs from it came from elsewhere (back, forward, a reset)
  // and replaces what the field shows.
  const [searchQuery, setSearchQuery] = useState(currentSearch);
  const pushedSearchRef = useRef(currentSearch);

  const pushSearch = (term: string) => {
    pushedSearchRef.current = term;
    void setListState({ search: term || null, page: null });
  };
  const handleSearch = useDebouncedCallback(pushSearch, 300);

  useEffect(() => {
    if (currentSearch === pushedSearchRef.current) return;
    pushedSearchRef.current = currentSearch;
    handleSearch.cancel();
    setSearchQuery(currentSearch);
  }, [currentSearch, handleSearch]);

  // Every filter starts the list again from its first page.
  const handleStatusChange = (value: string) => {
    const status = reservationListParsers.status.parse(value);
    void setListState({
      status: status === "all" ? null : status,
      operation: null,
      page: null,
    });
  };

  // What a status tab would show, loaded while the pointer is on it.
  const prefetchStatus = (value: string) => {
    const status = reservationListParsers.status.parse(value);
    if (status === null || status === currentStatus) return;
    prefetchList({ status: status === "all" ? null : status, operation: null, page: 1 });
  };

  const handlePeriodChange = (value: string | null) => {
    if (value === null) return;
    void setListState({
      period: reservationListParsers.period.parse(value),
      operation: null,
      page: null,
    });
  };

  const handlePaymentMethodChange = (value: string | null) => {
    if (value === null) return;
    void setListState({
      paymentMethod: reservationListParsers.paymentMethod.parse(value),
      page: null,
    });
  };

  const updateSearchQuery = (term: string) => {
    setSearchQuery(term);
    handleSearch(term);
  };

  const clearSearchQuery = () => {
    setSearchQuery("");
    handleSearch.cancel();
    if (currentSearch) pushSearch("");
  };

  // One way back to the whole list: every filter, the search and the page.
  const isNarrowed =
    currentStatus !== "all" ||
    currentPeriod !== "all" ||
    currentPaymentMethod !== "all" ||
    Boolean(searchQuery || currentSearch) ||
    Boolean(listState.operation);

  const resetFilters = () => {
    setSearchQuery("");
    handleSearch.cancel();
    pushedSearchRef.current = "";
    void setListState({
      status: null,
      period: null,
      paymentMethod: null,
      search: null,
      operation: null,
      sort: null,
      sortDirection: null,
      page: null,
    });
  };

  const getCount = (status: string): number => {
    if (status === "all") return counts.all;
    return counts[status as keyof Omit<ReservationCounts, "all">] || 0;
  };

  const getStatusLabel = (key: string): string => {
    if (key === "all") return t("filters.all");
    return t(`status.${key}`);
  };

  const getPeriodLabel = (key: string): string => {
    if (key === "all") return t("allPeriods");
    return t(`filters.${key}`);
  };

  // Map period keys to URL values
  const periodUrlMap: Record<string, string> = {
    all: "all",
    today: "today",
    upcoming: "upcoming",
    thisWeek: "week",
    thisMonth: "month",
    overdue: "overdue",
  };

  // Map URL values back to keys for display
  const urlToPeriodMap: Record<string, string> = {
    all: "all",
    today: "today",
    upcoming: "upcoming",
    week: "thisWeek",
    month: "thisMonth",
    overdue: "overdue",
  };

  // The same two selects inline on a computer and in the phone sheet.
  const periodSelect = (width: string) => (
    <Select value={currentPeriod} onValueChange={handlePeriodChange}>
      <SelectTrigger
        aria-label={t("period")}
        touch
        className={cn(width, currentPeriod !== "all" && ACTIVE_FILTER_CONTROL)}
      >
        <SelectValue placeholder={t("period")}>
          {getPeriodLabel(urlToPeriodMap[currentPeriod] || "all")}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {PERIOD_KEYS.map((key) => (
          <SelectItem key={key} value={periodUrlMap[key]} label={getPeriodLabel(key)}>
            {getPeriodLabel(key)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  const paymentSelect = (width: string) => (
    <Select value={currentPaymentMethod} onValueChange={handlePaymentMethodChange}>
      <SelectTrigger
        aria-label={t("paymentMethod")}
        touch
        className={cn(width, currentPaymentMethod !== "all" && ACTIVE_FILTER_CONTROL)}
      >
        <SelectValue placeholder={t("paymentMethod")}>
          {currentPaymentMethod === "all"
            ? t("allPaymentMethods")
            : t(`payment.methods.${currentPaymentMethod}`)}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all" label={t("allPaymentMethods")}>
          {t("allPaymentMethods")}
        </SelectItem>
        {PAYMENT_METHOD_KEYS.map((method) => (
          <SelectItem key={method} value={method} label={t(`payment.methods.${method}`)}>
            {t(`payment.methods.${method}`)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  // A status with its count: the requests waiting read as a notification, in
  // the notification colour (the sidebar's counter); the other counts stay neutral.
  const statusWithCount = (key: string, isActive: boolean) => {
    const count = getCount(key);
    const isNotification = key === "pending" && count > 0;

    return (
      <>
        {getStatusLabel(key)}
        <Badge
          variant={isNotification ? "notification" : "tertiary"}
          size={isNotification ? "count" : "sm"}
          className={cn(!isNotification && isActive && "text-foreground")}
        >
          {count}
        </Badge>
      </>
    );
  };

  // The same controls inline on a computer and in the phone's sheet.
  const statusSelect = (width: string) => (
    <Select value={currentStatus} onValueChange={(value) => value && handleStatusChange(value)}>
      <SelectTrigger
        aria-label={tTimeline("statusFilter")}
        touch
        className={cn(width, currentStatus !== "all" && ACTIVE_FILTER_CONTROL)}
      >
        <SelectValue>
          <span className="flex items-center gap-s">{statusWithCount(currentStatus, true)}</span>
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {STATUS_KEYS.map((key) => (
          <SelectItem key={key} value={key} label={getStatusLabel(key)}>
            <span className="flex items-center gap-s">
              {statusWithCount(key, currentStatus === key)}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
  const searchInput = (width: string) => (
    <SearchInput
      // Wide enough for « Rechercher une réservation... » beside the ⌘ F
      // hint: at w-64 it was cut mid-word.
      groupClassName={cn("min-w-0", width, LIST_CONTROL)}
      value={searchQuery}
      onChange={(event) => updateSearchQuery(event.target.value)}
      onClear={clearSearchQuery}
      placeholder={t("searchReservations")}
      clearLabel={t("clearSearch")}
    />
  );

  // The phone's chips: the four lists opened daily, each with the next one due first.
  const chips = [
    { key: "all", label: getStatusLabel("all"), state: null, isOn: !isNarrowed },
    {
      key: "pending",
      label: t("days.requests"),
      state: { status: "pending", period: null, sort: "startDate" },
      isOn: currentStatus === "pending",
    },
    {
      key: "overdue",
      label: t("filters.overdue"),
      state: { status: null, period: "overdue", sort: "startDate" },
      isOn: currentPeriod === "overdue",
    },
    {
      key: "ongoing",
      label: t("status.ongoing"),
      state: { status: "ongoing", period: null, sort: "endDate" },
      isOn: currentStatus === "ongoing",
    },
  ] as const;
  // The phone sheet's badge: what it holds that narrows the list and no chip shows.
  const sheetActiveCount = [
    currentStatus !== "all" && currentStatus !== "pending" && currentStatus !== "ongoing",
    currentPeriod !== "all" && currentPeriod !== "overdue",
    currentPaymentMethod !== "all",
    Boolean(currentSearch),
  ].filter(Boolean).length;

  return (
    <div className="space-y-xl max-md:space-y-m">
      <div className="flex gap-m md:hidden">
        {phoneSwitch}
        <ListFiltersDrawer
          label={tTimeline("filters")}
          triggerClassName={cn(
            "h-12 pointer-coarse:h-12 in-[.theme-lagon]:h-12",
            PHONE_BUTTON_SHAPE,
            PHONE_OUTLINE_TONE,
          )}
          activeCount={sheetActiveCount}
          canReset={isNarrowed}
          onReset={resetFilters}
          resetLabel={tTimeline("resetFilters")}
          applyLabel={tTimeline("applyFilters")}
        >
          {searchInput("w-full")}
          <ListFiltersSection title={tTimeline("statusFilter")}>
            {statusSelect("w-full")}
          </ListFiltersSection>
          <ListFiltersSection title={t("period")}>{periodSelect("w-full")}</ListFiltersSection>
          <ListFiltersSection title={t("payments")}>{paymentSelect("w-full")}</ListFiltersSection>
          {phoneLinks}
        </ListFiltersDrawer>
      </div>
      <div className="-mx-(--dashboard-gutter) flex gap-s overflow-x-auto px-(--dashboard-gutter) py-px md:hidden">
        {chips.map(({ key, label, state, isOn }) => (
          <button
            key={key}
            type="button"
            aria-pressed={isOn}
            data-attr={`reservations.phone-chip-${key}`}
            onClick={() => {
              if (!state) return resetFilters();
              void setListState({ ...state, sortDirection: "asc", operation: null, page: null });
            }}
            className="flex h-11 shrink-0 items-center gap-s corner-s px-m text-body-l shadow-[inset_0_0_0_1px_var(--muted-foreground)] outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:font-semibold aria-pressed:shadow-[inset_0_0_0_2px_var(--foreground)]"
          >
            {label}
            {key === "pending" && counts.pending > 0 ? (
              <span className="flex h-6 min-w-6 items-center justify-center corner-xs bg-foreground px-xs text-body-m font-semibold text-background">
                {counts.pending}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {/* Row 1: Status filter — underlined tabs, so it reads as "narrow the
          data" next to the segmented view switcher above it */}
      <div className="h-[41px] overflow-x-auto max-lg:hidden">
        <Tabs
          className="w-max"
          value={currentStatus}
          onValueChange={(value) => handleStatusChange(value as string)}
        >
          {/* Seven counted tabs, spaced as the notifications' pills: 4px
              apart, so each reads as its own item, with their 12px inset
              (the theme gives 16px, hence the `!`) and 2px less between a
              label and its count, so they stay whole at 1024. Narrower, a
              select takes over below. */}
          <TabsList variant="underline" className="gap-x-xs">
            {STATUS_KEYS.map((key) => (
              <TabsTab
                key={key}
                value={key}
                className="gap-xs px-l!"
                onPointerEnter={() => prefetchStatus(key)}
              >
                {statusWithCount(key, currentStatus === key)}
              </TabsTab>
            ))}
          </TabsList>
        </Tabs>
      </div>

      {/* Narrower than 1024 the seven tabs would scroll sideways: one select
          holds them, with the same counts, tinted once it narrows the list. */}
      <div className="max-md:hidden lg:hidden">{statusSelect("w-64")}</div>

      {/* Row 2: the list bar — what narrows the list, then how it shows. */}
      <div className="max-md:hidden">
        <ListToolbar end={endSlot}>
          {searchInput("w-72")}

          <div className="contents">
            {periodSelect("w-45")}
            {/* Wide enough for « Tous les moyens de paiement », never cut
              (w-60 lost its last letter to the pill's padding). */}
            {paymentSelect("w-64")}
          </div>

          {isNarrowed ? <TimelineResetFiltersButton onReset={resetFilters} /> : null}
        </ListToolbar>
      </div>
    </div>
  );
};
