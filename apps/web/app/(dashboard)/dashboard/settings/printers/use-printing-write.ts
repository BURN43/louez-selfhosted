"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import { toastManager } from "@louez/ui";

import { apiErrorMessageKey } from "@/lib/orpc/errors";
import { orpc } from "@/lib/orpc/react";

/** A change to the printers: what the page shows is read again, a refusal is said. */
export const usePrintingWrite = <T extends object>(options: T) => {
  const t = useTranslations();
  const queryClient = useQueryClient();
  return {
    ...options,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.dashboard.printing.key() }),
    onError: (error: Error) => {
      toastManager.add({
        title: t(apiErrorMessageKey(error, (key) => t.has(key))),
        type: "error",
      });
    },
  };
};
