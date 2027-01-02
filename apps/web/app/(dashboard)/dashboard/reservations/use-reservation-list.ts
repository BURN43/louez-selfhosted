import { useCallback } from "react";

import { useQueryClient } from "@tanstack/react-query";
import { useQueryStates } from "nuqs";

import type { ListReservationsInput } from "@louez/api/contracts/reservations";

import { orpc } from "@/lib/orpc/react";
import { reservationsQueries } from "@/lib/queries/reservations.queries";

import {
  reservationListParsers,
  toReservationListInput,
  type ReservationListState,
} from "./reservations-list-query";

/**
 * How long a page of the list stays fresh: coming back to a tab, a sort or a
 * page seen a moment ago shows it at once, without asking again. A change to a
 * reservation invalidates every page (`invalidateReservationAll`), so this
 * never hides one.
 */
const RESERVATION_LIST_STALE_TIME = 30_000;

export function reservationListQueryOptions(input: ListReservationsInput) {
  return { ...reservationsQueries.list(input), staleTime: RESERVATION_LIST_STALE_TIME };
}

const DAY_LIST_LIMIT = 100;

/** The phone's days: everything from today on, oldest start first, read on by cursor. */
export const upcomingReservationsQueryOptions = () =>
  orpc.dashboard.reservations.list.infiniteOptions({
    input: (cursor: string | undefined) => ({
      archived: "exclude" as const,
      period: "upcoming" as const,
      sort: "startDate" as const,
      sortDirection: "asc" as const,
      limit: DAY_LIST_LIMIT,
      cursor,
    }),
    initialPageParam: undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    staleTime: RESERVATION_LIST_STALE_TIME,
  });

/** What previous days left behind, above them. */
export const overdueReservationsQueryOptions = () =>
  reservationListQueryOptions({
    archived: "exclude",
    period: "overdue",
    sort: "startDate",
    sortDirection: "asc",
    limit: DAY_LIST_LIMIT,
  });

/**
 * The list's filters, search, sort and page, read from and written to the URL
 * without a server round trip: the list's query follows them on the client.
 * Each change is a history entry, so back and forward walk through them.
 */
export function useReservationListState() {
  return useQueryStates(reservationListParsers, { shallow: true, history: "push" });
}

/**
 * Loads the page a control would show before it is clicked (a status tab
 * hovered, the pagination approached), so the click finds it ready. Same key,
 * same freshness as the list's own query: the click asks nothing more.
 */
export function usePrefetchReservationList() {
  const queryClient = useQueryClient();
  const [state] = useReservationListState();

  return useCallback(
    (patch: Partial<ReservationListState>) => {
      void queryClient.prefetchQuery(
        reservationListQueryOptions(toReservationListInput({ ...state, ...patch })),
      );
    },
    [queryClient, state],
  );
}
