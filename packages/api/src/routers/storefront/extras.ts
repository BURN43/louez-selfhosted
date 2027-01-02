import { storefrontExtraSchema, storefrontExtrasInputSchema } from "@louez/validations";
import { z } from "zod";

import { storefrontProcedure } from "../../procedures";
import { listCartExtras } from "../../services/extras";

/** The extras a customer may add to the products of their cart. */
const forCart = storefrontProcedure
  .input(storefrontExtrasInputSchema)
  .output(z.array(storefrontExtraSchema))
  .handler(({ context, input }) => listCartExtras(context.store.id, input.lines));

export const storefrontExtrasRouter = { forCart };
