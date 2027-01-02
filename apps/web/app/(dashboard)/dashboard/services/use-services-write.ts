"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import { toastManager } from "@louez/ui";

import { apiErrorMessageKey } from "@/lib/orpc/errors";
import { orpc } from "@/lib/orpc/react";

/** A change to the services or their requests: both are read again, a refusal is said. */
export const useServicesWrite = <T extends object>(options: T) => {
  const t = useTranslations();
  const queryClient = useQueryClient();
  return {
    ...options,
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: orpc.dashboard.storeServices.key() }),
        queryClient.invalidateQueries({ queryKey: orpc.dashboard.serviceRequests.key() }),
      ]),
    onError: (error: Error) => {
      toastManager.add({
        title: t(apiErrorMessageKey(error, (key) => t.has(key))),
        type: "error",
      });
    },
  };
};
