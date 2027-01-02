"use client";

import { useState } from "react";

import { useQuery } from "@tanstack/react-query";

import { orpc } from "@/lib/orpc/react";

/** What of the reservation can be e-mailed and what was, and the dialog that sends it. */
export const useDocumentEmails = (reservationId: string, canSend: boolean, enabled: boolean) => {
  const { data } = useQuery({
    ...orpc.dashboard.reservationDocuments.list.queryOptions({ input: { reservationId } }),
    enabled,
    refetchInterval: ({ state }) => (state.data?.isWaiting ? 5000 : false),
  });
  // Each opening is a send of its own: `count` mounts the dialog anew.
  const [sending, setSending] = useState({ open: false, count: 0, keys: [] as string[] });

  return {
    data,
    sending,
    /** Opens the dialog with these documents ticked; absent for who may not send. */
    openSend:
      canSend && data
        ? (keys: string[] = []) =>
            setSending(({ count }) => ({ open: true, count: count + 1, keys }))
        : undefined,
    setOpen: (open: boolean) => setSending((current) => ({ ...current, open })),
  };
};

export type DocumentEmails = ReturnType<typeof useDocumentEmails>;
