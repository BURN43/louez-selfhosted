import {
  isReservationChangeBusyError,
  reservationActivity,
  reservations,
  runReservationOnlyChange,
  toWholeSeconds,
} from "@louez/db";
import { and, desc, eq } from "drizzle-orm";
import { nanoid } from "nanoid";

import {
  identityCheckErrors,
  readIdentityCheck,
  type IdentityCheckHistory,
  type SetIdentityCheckedInput,
} from "../contracts/reservation-identity-check";
import { reservationErrors } from "../contracts/reservations";

/**
 * "The customer's identity document was looked at before the handover": only
 * that it was, by whom and when, never a copy or a number. The reservation's
 * history is its one record (a `modified` entry, `identityCheck`), so undoing
 * it leaves both lines. It names the customer it was made for: a reservation
 * given to someone else asks again. It is the store's choice
 * (`identityCheckEnabled`, off by default) and never blocks a pickup.
 *
 * Returns whether something was written: already as asked, nothing is.
 */
export async function setReservationIdentityChecked(
  caller: { storeId: string; userId: string; enabled: boolean },
  input: SetIdentityCheckedInput,
): Promise<boolean> {
  let outcome: boolean | Error;
  try {
    outcome = await runReservationOnlyChange(
      { reservationId: input.reservationId, storeId: caller.storeId },
      async (tx): Promise<boolean | Error> => {
        const [locked] = await tx
          .select({ status: reservations.status, customerId: reservations.customerId })
          .from(reservations)
          .where(
            and(eq(reservations.id, input.reservationId), eq(reservations.storeId, caller.storeId)),
          );
        if (!locked) return reservationErrors.notFound(input.reservationId);
        if (!caller.enabled) return identityCheckErrors.disabled(input.reservationId);
        if (locked.status !== "confirmed") {
          return identityCheckErrors.notConfirmed(input.reservationId, locked.status);
        }
        const history = await tx
          .select({
            activityType: reservationActivity.activityType,
            metadata: reservationActivity.metadata,
            createdAt: reservationActivity.createdAt,
          })
          .from(reservationActivity)
          .where(eq(reservationActivity.reservationId, input.reservationId))
          .orderBy(desc(reservationActivity.createdAt));
        const current = readIdentityCheck(history, locked.customerId);
        if ((current !== null) === input.checked) return false;

        // The history is read by its time, kept to the second: one entry never ties with the last.
        const now = toWholeSeconds(new Date()).getTime();
        const last = history[0]?.createdAt.getTime() ?? 0;
        await tx.insert(reservationActivity).values({
          id: nanoid(),
          reservationId: input.reservationId,
          userId: caller.userId,
          activityType: "modified",
          metadata: {
            identityCheck: {
              checked: input.checked,
              customerId: locked.customerId,
            } satisfies IdentityCheckHistory,
          },
          createdAt: new Date(now > last ? now : last + 1000),
        });
        return true;
      },
    );
  } catch (error) {
    if (isReservationChangeBusyError(error)) throw reservationErrors.busy(input.reservationId);
    throw error;
  }
  if (outcome instanceof Error) throw outcome;
  return outcome;
}
