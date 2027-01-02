import { saveExtraInputSchema } from "@louez/validations";

import { listExtrasOutput, saveExtraOutput } from "../../contracts/extras";
import { listExtras, saveExtra } from "../../services/extras";
import { sessionStoreProcedure } from "./session-procedures";

/** Extras offered next to the products; one is deleted as the product it is. */
const list = sessionStoreProcedure("products.listExtras", { domain: "products", level: "read" })
  .output(listExtrasOutput)
  .handler(({ context }) => listExtras(context.actor.storeId));

const save = sessionStoreProcedure("products.saveExtra", { domain: "products", level: "write" })
  .input(saveExtraInputSchema)
  .output(saveExtraOutput)
  .handler(({ context, input }) => saveExtra(context.actor.storeId, input));

export const dashboardExtrasRouter = { list, save };
