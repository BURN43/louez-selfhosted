import { z } from "zod";

import { apiError } from "../platform/errors";

export const setIdentityCheckedInput = z.object({
  reservationId: z.string().min(1).max(64),
  /** false takes the check back. */
  checked: z.boolean(),
});
export type SetIdentityCheckedInput = z.infer<typeof setIdentityCheckedInput>;

export const setIdentityCheckedOutput = z.object({ changed: z.boolean() });

/** What a `modified` history entry keeps of an identity check: no document, no number. */
export const identityCheckHistorySchema = z.object({
  checked: z.boolean(),
  /** Whose document was looked at. */
  customerId: z.string().nullable(),
});
export type IdentityCheckHistory = z.infer<typeof identityCheckHistorySchema>;

/** The identity check an entry records; null for any other entry. */
export const identityCheckOf = (entry: {
  activityType: string;
  metadata: Record<string, unknown> | null;
}): IdentityCheckHistory | null => {
  if (entry.activityType !== "modified") return null;
  const history = identityCheckHistorySchema.safeParse(entry.metadata?.identityCheck);
  return history.success ? history.data : null;
};

/** The entry that stands for this customer: the latest one, unless it took the check back. */
export const readIdentityCheck = <
  T extends {
    activityType: string;
    metadata: Record<string, unknown> | null;
    createdAt: Date | string;
  },
>(
  history: readonly T[],
  customerId: string | null,
): T | null => {
  let latest: T | null = null;
  for (const entry of history) {
    if (!identityCheckOf(entry)) continue;
    if (!latest || new Date(entry.createdAt) > new Date(latest.createdAt)) latest = entry;
  }
  const check = latest && identityCheckOf(latest);
  return check?.checked && check.customerId === customerId ? latest : null;
};

export const identityCheckErrors = {
  disabled: (id: string) =>
    apiError("CONFLICT", "IDENTITY_CHECK_DISABLED", {
      message:
        "Not changed: this store does not check identity documents. It is turned on with identityCheckEnabled in the store's reservation rules.",
      i18nKey: "errors.identityCheckDisabled",
      details: { id },
    }),
  /** Only a confirmed reservation, before pickup, is checked or unchecked. */
  notConfirmed: (id: string, status: string) =>
    apiError("CONFLICT", "IDENTITY_CHECK_NOT_CONFIRMED", {
      message: `Not changed: a ${status} reservation takes no identity check. Only a confirmed one, before pickup, does.`,
      i18nKey: "errors.identityCheckNotConfirmed",
      details: { id, status },
    }),
};
