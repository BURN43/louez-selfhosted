import { orpc } from "@/lib/orpc/react";

/** The problems a reservation had with its items. */
export const incidentsMutations = {
  create: () => orpc.dashboard.incidents.create.mutationOptions(),
  update: () => orpc.dashboard.incidents.update.mutationOptions(),
  release: () => orpc.dashboard.incidents.release.mutationOptions(),
};
