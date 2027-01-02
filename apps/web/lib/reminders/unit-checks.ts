import { listDueUnitChecks, type DueUnitCheck } from "@louez/api/services";
import { db, productUnits, products, stores, unitCheckReminders } from "@louez/db";
import { toStoreTime } from "@louez/utils";
import { and, eq, inArray, isNotNull, or } from "drizzle-orm";
import { nanoid } from "nanoid";

import { dispatchUnitCheckReminder } from "@/lib/notifications/dispatcher";

/** Nobody is told of a date at night: the day's reminders wait for the store's morning. */
const MORNING = "07:00";

/**
 * Takes the checks not told yet at their stage. The unique key settles two
 * runs at once: each occurrence goes to one of them.
 */
async function claimReminders(checks: DueUnitCheck[]) {
  const claimed: Array<{ id: string; check: DueUnitCheck }> = [];
  for (const check of checks) {
    const id = nanoid();
    const [result] = await db.insert(unitCheckReminders).ignore().values({
      id,
      productUnitId: check.unitId,
      kind: check.kind,
      until: check.until,
      stage: check.stage,
    });
    if (result.affectedRows === 1) claimed.push({ id, check });
  }
  return claimed;
}

/**
 * Tells each store of its units' tests and inspections that run out: 30 days
 * before, 7 days before, and once they have. One message a store holds them
 * all. A message that could not go gives its claims back, for the next run.
 */
export async function processUnitCheckReminders(
  now: Date = new Date(),
  dispatch: typeof dispatchUnitCheckReminder = dispatchUnitCheckReminder,
) {
  const result = { storesNotified: 0, errors: [] as string[] };
  const candidates = await db
    .selectDistinct({ id: stores.id, settings: stores.settings })
    .from(productUnits)
    .innerJoin(products, eq(products.id, productUnits.productId))
    .innerJoin(stores, eq(stores.id, products.storeId))
    .where(
      and(
        eq(productUnits.lifecycleStatus, "active"),
        or(isNotNull(productUnits.huUntil), isNotNull(productUnits.inspectionUntil)),
      ),
    );

  for (const store of candidates) {
    const timezone = store.settings?.timezone;
    if (toStoreTime(now, timezone) < MORNING) continue;
    let claimed: Awaited<ReturnType<typeof claimReminders>> = [];
    try {
      claimed = await claimReminders(await listDueUnitChecks({ id: store.id, timezone }, now));
      if (claimed.length === 0) continue;
      await dispatch(
        store.id,
        claimed.map(({ check }) => check),
      );
      result.storesNotified++;
    } catch (error) {
      if (claimed.length > 0) {
        await db.delete(unitCheckReminders).where(
          inArray(
            unitCheckReminders.id,
            claimed.map(({ id }) => id),
          ),
        );
      }
      result.errors.push(
        `Store ${store.id} unit check reminder error: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    }
  }
  return result;
}
