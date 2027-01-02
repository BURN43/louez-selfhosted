import { createDefectSchema } from "@louez/validations";
import { z } from "zod";

import { apiError } from "../platform/errors";

/** What is wrong with an item, noted until it is fixed. */

export const createDefectInput = createDefectSchema;
export const createDefectOutput = z.object({
  defect: z.object({
    id: z.string(),
    description: z.string(),
    isUnsafe: z.boolean(),
    photoUrl: z.string().nullable(),
  }),
});

export const fixDefectInput = z.object({ defectId: z.string().min(1).max(21) });
export const fixDefectOutput = z.object({ ok: z.literal(true) });

export const defectErrors = {
  itemNotFound: (id: string) =>
    apiError("NOT_FOUND", "DEFECT_ITEM_NOT_FOUND", {
      message: `The store has no such item: ${id}.`,
      i18nKey: "errors.notFound",
      details: { id },
    }),
};
