"use client";

import { useQuery } from "@tanstack/react-query";

import { orpc } from "@/lib/orpc/react";

const REFRESH_MS = 60_000;

/** Requests for an offer nobody took up yet. */
export const useNewServiceRequestCount = () =>
  useQuery({
    ...orpc.dashboard.serviceRequests.count.queryOptions(),
    refetchInterval: REFRESH_MS,
    // A count that cannot be read is no count: the page itself says what failed.
    meta: { silent: true },
  }).data?.new ?? 0;
