import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import { toastManager } from "@louez/ui";

import { apiErrorText } from "@/lib/orpc/errors";
import { defectsMutations } from "@/lib/queries/defects.queries";

import type { DefectDraft } from "./defect-dialog";
import type { ShownDefect } from "./defect-list";

/** Notes a defect on the item, or that it is fixed: kept at once, for the next handover too. */
export const useItemDefects = (item: { productId: string; productUnitId: string | null }) => {
  const tErrors = useTranslations("errors");
  const onError = (error: unknown) =>
    toastManager.add({ title: apiErrorText(error, tErrors), type: "error" });
  const create = useMutation({ ...defectsMutations.create(), onError });
  const fix = useMutation({ ...defectsMutations.fix(), onError });
  return {
    isPending: create.isPending || fix.isPending,
    add: ({ description, isUnsafe, photo }: DefectDraft, onAdded: (defect: ShownDefect) => void) =>
      create.mutate(
        { ...item, description, isUnsafe, photoKey: photo?.key ?? null },
        { onSuccess: ({ defect }) => onAdded(defect) },
      ),
    fix: (defectId: string, onFixed: () => void) =>
      fix.mutate({ defectId }, { onSuccess: onFixed }),
  };
};
