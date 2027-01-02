import { z } from "zod";

import {
  EMAIL_BLOCKS,
  EMAIL_FONTS,
  EMAIL_PLACEHOLDERS,
  EMAIL_TEMPLATE_KEYS,
  safeEmailLink,
  type EmailFont,
} from "@louez/types";

import { apiError } from "../platform/errors";

/** The e-mails a store's customers get, as the store edits them. */

const markSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("bold") }),
  z.object({ type: z.literal("italic") }),
  z.object({
    type: z.literal("link"),
    attrs: z.object({
      href: z
        .string()
        .max(2048)
        .refine((href) => safeEmailLink(href) !== null),
    }),
  }),
]);

const inlineSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("text"),
    text: z.string().max(5000),
    marks: z.array(markSchema).max(3).optional(),
  }),
  z.object({
    type: z.literal("placeholder"),
    attrs: z.object({ id: z.enum(EMAIL_PLACEHOLDERS) }),
  }),
  z.object({ type: z.literal("hardBreak") }),
]);

/** What the editor writes, and nothing else: no HTML, no node Louez does not draw. */
const documentSchema = z.object({
  type: z.literal("doc"),
  content: z
    .array(
      z.discriminatedUnion("type", [
        z.object({
          type: z.enum(["heading", "paragraph"]),
          content: z.array(inlineSchema).max(200).optional(),
        }),
        z.object({
          type: z.literal("block"),
          attrs: z.object({ id: z.enum(EMAIL_BLOCKS), hidden: z.boolean() }),
        }),
      ]),
    )
    .min(1)
    .max(100),
});

const templateSchema = z.enum(EMAIL_TEMPLATE_KEYS);

const emailSchema = z.object({
  /** The store's language, which the text is written in. */
  locale: z.string().regex(/^[a-z]{2}$/),
  subject: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .regex(/^[^\r\n]*$/),
  document: documentSchema,
});

export const saveCustomerEmailInput = z.object({ template: templateSchema, email: emailSchema });
export const resetCustomerEmailInput = z.object({ template: templateSchema });
export const sendSampleCustomerEmailInput = saveCustomerEmailInput;
export type SaveCustomerEmailInput = z.infer<typeof saveCustomerEmailInput>;

export const saveEmailDesignInput = z.object({
  /** The e-mails' own logo, uploaded by the store; null takes the store's. */
  logoUrl: z.string().min(1).max(2048).nullable(),
  /** The buttons' own colour; null takes the store's. */
  color: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .nullable(),
  font: z.enum(Object.keys(EMAIL_FONTS) as [EmailFont, ...EmailFont[]]),
  footer: z.string().trim().max(600).nullable(),
});
export type SaveEmailDesignInput = z.infer<typeof saveEmailDesignInput>;

export const customerEmailsWriteOutput = z.object({ ok: z.literal(true) });
export const sendSampleCustomerEmailOutput = z.object({ to: z.string() });

export const customerEmailErrors = {
  notSent: () =>
    apiError("CONFLICT", "SAMPLE_EMAIL_NOT_SENT", {
      message: "The test e-mail could not be sent.",
      i18nKey: "errors.sampleEmailNotSent",
    }),
  tooManyTests: () =>
    apiError("TOO_MANY_REQUESTS", "SAMPLE_EMAIL_TOO_MANY", {
      message: "Too many test e-mails. Wait a few minutes.",
      i18nKey: "errors.sampleEmailTooMany",
    }),
};
