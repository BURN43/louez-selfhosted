"use client";

import { useMemo } from "react";

import { useQuery } from "@tanstack/react-query";

import { useCartActions, useCartState } from "@/contexts/cart-context";
import { extrasQueries } from "@/lib/queries/extras.queries";
import { toExtraLineInput } from "@/lib/storefront/util.extras";

import { ExtrasPicker } from "./extras-picker";

/** The extras of the whole cart, chosen straight into it. Nothing when the store has none. */
export const CartExtras = ({ className }: { className?: string }) => {
  const { items, period } = useCartState();
  const { addItem, removeItem } = useCartActions();
  const lines = items
    .filter((item) => !item.extra)
    .map((item) => ({ productId: item.productId, quantity: item.quantity }));
  const { data: extras = [] } = useQuery(extrasQueries.forCart(lines));
  const selectedIds = useMemo(
    () => new Set(items.filter((item) => item.extra).map((item) => item.productId)),
    [items],
  );

  return (
    <ExtrasPicker
      className={className}
      extras={extras}
      selectedIds={selectedIds}
      period={period ? { start: new Date(period.startDate), end: new Date(period.endDate) } : null}
      onSelect={(extra) => addItem(toExtraLineInput(extra))}
      onRemove={(extra) => removeItem(extra.id)}
    />
  );
};
