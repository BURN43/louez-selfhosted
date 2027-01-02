import { orpc } from "@/lib/orpc/react";

/** What is wrong with an item, until it is fixed. */
export const defectsMutations = {
  create: () => orpc.dashboard.defects.create.mutationOptions(),
  fix: () => orpc.dashboard.defects.fix.mutationOptions(),
};
