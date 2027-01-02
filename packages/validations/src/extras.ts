import { z } from "zod";

/** Money and distances typed by hand: "12,5" and "12.5" both read 12.5. */
const decimalText = z
  .string()
  .trim()
  .transform((value) => value.replace(",", "."))
  .pipe(z.string().regex(/^\d{1,7}(\.\d{1,2})?$/, "errors.invalidPrice"));

const idList = z.array(z.string().min(1).max(64)).max(500);

export const productExtraSchema = z.object({
  kind: z.enum(["standard", "mileage", "driver"]),
  chargePer: z.enum(["booking", "item"]),
  choiceGroup: z.string().nullable(),
  productIds: z.array(z.string()),
  categoryIds: z.array(z.string()),
  mileage: z
    .object({ includedKm: z.number().nullable(), extraKmPrice: z.string().nullable() })
    .nullable(),
});

/** An extra as the dashboard's form sends it: the whole extra, each time. */
export const saveExtraInputSchema = z
  .object({
    /** Left out to create one. */
    id: z.string().min(1).max(64).optional(),
    name: z.string().trim().min(2, "errors.nameRequired").max(255),
    description: z.string().trim().max(500),
    price: decimalText,
    /** Per day, billed as the store bills its rentals, or one fixed amount. */
    priceKind: z.enum(["day", "fixed"]),
    isActive: z.boolean(),
    kind: z.enum(["standard", "mileage", "driver"]),
    chargePer: z.enum(["booking", "item"]),
    choiceGroup: z.string().trim().max(60),
    productIds: idList,
    categoryIds: idList,
    /** Mileage packages only; null means unlimited. */
    includedKm: z.number().int().min(0).max(1_000_000).nullable(),
    /** Mileage packages only; "" when the store states none. */
    extraKmPrice: z.union([z.literal(""), decimalText]),
    /** Name of the checkout field a driver extra asks, in the store's language. */
    driverFieldLabel: z.string().trim().min(1).max(100).optional(),
  })
  .refine((value) => value.kind !== "driver" || value.driverFieldLabel !== undefined, {
    path: ["driverFieldLabel"],
    message: "errors.invalidData",
  });

export type SaveExtraInput = z.input<typeof saveExtraInputSchema>;

/** An extra as the dashboard lists it. */
export const dashboardExtraSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  price: z.string(),
  priceKind: z.enum(["day", "fixed"]),
  isActive: z.boolean(),
  extra: productExtraSchema,
});
export type DashboardExtra = z.infer<typeof dashboardExtraSchema>;

/** An extra as a customer may choose it for the products of their cart. */
export const storefrontExtraSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  price: z.string(),
  pricingKind: z.enum(["duration", "fixed"]),
  pricingMode: z.enum(["hour", "day", "week"]),
  basePeriodMinutes: z.number().nullable(),
  /** Units the booking takes: 1, or one per item the extra applies to. */
  quantity: z.number().int().min(1),
  chargePer: z.enum(["booking", "item"]),
  choiceGroup: z.string().nullable(),
  mileage: productExtraSchema.shape.mileage,
});
export type StorefrontExtra = z.infer<typeof storefrontExtraSchema>;

export const storefrontExtrasInputSchema = z.object({
  lines: z
    .array(
      z.object({
        productId: z.string().trim().min(1).max(64),
        quantity: z.number().int().min(1).max(999),
      }),
    )
    .max(50),
});
