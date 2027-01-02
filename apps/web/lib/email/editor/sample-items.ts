import { db, products } from "@louez/db";
import { and, asc, eq } from "drizzle-orm";

import type { EmailItem } from "../templates/components";
import { getEmailItemImageUrl } from "../util.email-item-image";

/** What the sample booking of the e-mail editor rents: a few of the store's own products. */
export const loadSampleEmailItems = async (storeId: string): Promise<EmailItem[]> => {
  const rows = await db
    .select({ name: products.name, price: products.price, images: products.images })
    .from(products)
    .where(and(eq(products.storeId, storeId), eq(products.status, "active")))
    .orderBy(asc(products.name))
    .limit(2);
  if (rows.length === 0) return [{ name: "…", quantity: 1, totalPrice: 45 }];
  return rows.map(({ name, price, images }) => ({
    name,
    quantity: 1,
    totalPrice: Number(price),
    imageUrl: getEmailItemImageUrl(images?.[0]),
  }));
};
