import assert from "node:assert/strict";
import { describe, test } from "node:test";

import type { ProductExtra } from "@louez/types";

import { resolveExtraQuantities, type CartExtraFacts } from "./extra-quantities";

const extra = (values: Partial<ProductExtra> = {}): ProductExtra => ({
  kind: "standard",
  chargePer: "booking",
  choiceGroup: null,
  productIds: [],
  categoryIds: [],
  mileage: null,
  ...values,
});

const facts = (
  extras: Record<string, ProductExtra>,
  rest: Partial<Omit<CartExtraFacts, "extras">> = {},
): CartExtraFacts => ({
  extras: new Map(Object.entries(extras)),
  categoryIds: new Map([
    ["trailer", ["trailers"]],
    ["plate", ["tools"]],
  ]),
  accessoryIds: new Set(),
  ...rest,
});

const line = (productId: string, quantity = 1) => ({ productId, quantity });

describe("extra quantities", () => {
  test("an extra counts once per booking, or once per item, whatever was asked", () => {
    const lines = [line("trailer", 2), line("plate"), line("once", 9), line("each", 1)];
    assert.deepEqual(
      resolveExtraQuantities(lines, facts({ once: extra(), each: extra({ chargePer: "item" }) })),
      [null, null, 1, 3],
    );
  });

  test("only the products and categories it is offered for count", () => {
    const lines = [line("trailer", 2), line("plate", 3), line("byCategory"), line("byProduct")];
    assert.deepEqual(
      resolveExtraQuantities(
        lines,
        facts({
          byCategory: extra({ chargePer: "item", categoryIds: ["trailers"] }),
          byProduct: extra({ chargePer: "item", productIds: ["plate"] }),
        }),
      ),
      [null, null, 2, 3],
    );
  });

  test("an extra nothing in the cart takes is not bookable, alone least of all", () => {
    assert.deepEqual(resolveExtraQuantities([line("alone")], facts({ alone: extra() })), [0]);
    assert.deepEqual(
      resolveExtraQuantities(
        [line("plate"), line("straps")],
        facts({ straps: extra({ categoryIds: ["trailers"] }) }),
      ),
      [null, 0],
    );
  });

  test("the last choice of a group stands, and an extra is booked on one line", () => {
    const lines = [line("trailer"), line("km100"), line("straps"), line("km300"), line("straps")];
    assert.deepEqual(
      resolveExtraQuantities(
        lines,
        facts({
          km100: extra({ choiceGroup: "Kilometres" }),
          km300: extra({ choiceGroup: " kilometres " }),
          straps: extra(),
        }),
      ),
      [null, 0, 0, 1, 1],
    );
  });

  test("the accessory of another product is no item of its own", () => {
    assert.deepEqual(
      resolveExtraQuantities(
        [line("trailer"), line("plate"), line("each")],
        facts({ each: extra({ chargePer: "item" }) }, { accessoryIds: new Set(["plate"]) }),
      ),
      [null, null, 1],
    );
  });
});
