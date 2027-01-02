import { z } from "zod";

/** An amount in the store's currency, as the database keeps them: "40" or "40.00". */
const amount = z
  .string()
  .regex(/^\d{1,6}(\.\d{1,2})?$/)
  .nullable();

const section = z.object({
  key: z.string().min(1).max(40),
  title: z.string().trim().min(1).max(120),
  text: z.string().trim().max(6000),
  enabled: z.boolean(),
});

/** The rental terms the store saves. The server keeps only the sections it knows, in their order. */
export const rentalContractTemplateSchema = z.object({
  values: z.object({
    cleaningFee: amount,
    minimumAge: z.number().int().min(16).max(99).nullable(),
    lateReturnDays: z.number().int().min(1).max(30),
    freeCancellationHours: z.number().int().min(0).max(8760).nullable(),
    lateCancellationDays: z.number().int().min(1).max(30),
    abroad: z.enum(["forbidden", "on_request", "allowed"]),
    ownExpenses: amount,
    insuranceScope: z
      .string()
      .trim()
      .max(300)
      .nullable()
      .transform((scope) => scope || null),
    excess: amount,
  }),
  sections: z.array(section).max(30),
  additions: z.array(section.extend({ categoryIds: z.array(z.string().max(21)).max(200) })).max(10),
});
export type RentalContractTemplateInput = z.infer<typeof rentalContractTemplateSchema>;

const text = (max: number) => z.string().trim().max(max);

/**
 * The company's details, kept in one place. Only the name is required: a
 * store fills the rest in when it has it, and the page says what is missing.
 */
export const companyIdentitySchema = z.object({
  legalName: text(255).min(1),
  legalForm: text(100),
  ownerName: text(255),
  street: text(255),
  postalCode: text(20),
  city: text(255),
  phone: text(50),
  email: z.union([z.literal(""), z.string().trim().pipe(z.email().max(255))]),
  /** Where customers collect; empty when it is the company's own address. */
  pickupAddress: text(500),
  /** § 19 UStG: the company charges no VAT. */
  smallBusiness: z.boolean(),
  taxNumber: text(64),
  vatNumber: text(64),
  registerCourt: text(255),
  registerNumber: text(64),
});
export type CompanyIdentityInput = z.infer<typeof companyIdentitySchema>;
