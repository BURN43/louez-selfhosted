import {
  createDefectInput,
  createDefectOutput,
  fixDefectInput,
  fixDefectOutput,
} from "../../contracts/defects";
import type { ProcedureScope } from "../../platform/permissions";
import { createDefect, fixDefect } from "../../services/item-defects";
import { productActor } from "./product-context";
import { sessionStoreProcedure } from "./session-procedures";

/** What is wrong with an item: noted at the counter or on its page, until it is fixed. */

const WRITE: ProcedureScope = { domain: "reservations", level: "write" };

const create = sessionStoreProcedure("defects.create", WRITE)
  .input(createDefectInput)
  .output(createDefectOutput)
  .handler(async ({ context, input }) => {
    const { id, description, isUnsafe, photo } = await createDefect(
      productActor(context),
      context.ports.storage,
      input,
    );
    return { defect: { id, description, isUnsafe, photoUrl: photo?.url ?? null } };
  });

const fix = sessionStoreProcedure("defects.fix", WRITE)
  .input(fixDefectInput)
  .output(fixDefectOutput)
  .handler(async ({ context, input }) => {
    await fixDefect(context.actor.storeId, input.defectId);
    return { ok: true as const };
  });

export const dashboardDefectsRouter = { create, fix };
