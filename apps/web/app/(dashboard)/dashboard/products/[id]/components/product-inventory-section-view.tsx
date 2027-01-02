"use client";

import { Card, CardContent } from "@louez/ui";

import type { ProductInventoryUnit } from "../queries";
import { ProductUnitsTable } from "./product-units-table";

/** A product's numbered units in a card of their own, to look at only (the landing demo). */
export const ProductInventorySectionView = ({ units }: { units: ProductInventoryUnit[] }) => (
  <Card>
    <CardContent>
      <ProductUnitsTable units={units} readOnly />
    </CardContent>
  </Card>
);
