import { dashboardExtraSchema } from "@louez/validations";
import { z } from "zod";

import { apiError } from "../platform/errors";

/** The store's extras, as the dashboard reads and writes them. */

export const listExtrasOutput = z.array(dashboardExtraSchema);
export const saveExtraOutput = z.object({ id: z.string() });

export const extraErrors = {
  notFound: (id: string) =>
    apiError("NOT_FOUND", "EXTRA_NOT_FOUND", {
      message: `This store has no extra ${id}.`,
      i18nKey: "errors.notFound",
      details: { id },
    }),
  targetsNotFound: () =>
    apiError("BAD_REQUEST", "EXTRA_TARGETS_NOT_FOUND", {
      message: "None of the products and categories this extra is for belongs to the store.",
      i18nKey: "errors.invalidData",
    }),
};
