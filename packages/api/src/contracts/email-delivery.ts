import { z } from "zod";

import { apiError } from "../platform/errors";

/** How the instance sends its e-mail: the SMTP settings saved in the dashboard. */

/** The ports mail providers take mail on. */
const SMTP_PORT_CHOICES = [465, 587, 2525] as const;

/** One line: it ends up in an e-mail's header. */
const line = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(/^[^\r\n]*$/);

export const saveEmailDeliveryInput = z.object({
  /** Where it may lead is checked when connecting (packages/email transport.ts). */
  host: z
    .string()
    .trim()
    .toLowerCase()
    .max(255)
    .regex(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/),
  port: z
    .number()
    .int()
    .refine(
      (port) =>
        SMTP_PORT_CHOICES.some((choice) => choice === port) ||
        process.env.NODE_ENV === "development",
    ),
  username: line(255),
  /** Blank keeps the saved one, as long as the host and the user stay the same. */
  password: z.string().max(500),
  fromName: line(255).regex(/^[^"<>]*$/),
  fromAddress: z.email().max(255),
});
export type SaveEmailDeliveryInput = z.infer<typeof saveEmailDeliveryInput>;

export const emailDeliveryWriteOutput = z.object({ ok: z.literal(true) });
export const sendTestEmailOutput = z.object({ to: z.string() });

/** What went wrong, without the server's own words. */
export const SMTP_PROBLEMS = ["auth", "host", "connection", "tls", "sender", "unknown"] as const;
export type SmtpProblemKind = (typeof SMTP_PROBLEMS)[number];

export const emailDeliveryErrors = {
  /** The SMTP_* variables win, or this member does not run the instance. */
  notEditable: () =>
    apiError("FORBIDDEN", "EMAIL_DELIVERY_NOT_EDITABLE", {
      message: "The e-mail delivery of this instance is not set here.",
      i18nKey: "errors.emailDeliveryNotEditable",
    }),
  passwordRequired: () =>
    apiError("BAD_REQUEST", "EMAIL_DELIVERY_PASSWORD_REQUIRED", {
      message: "The password is needed again for another server or user.",
      i18nKey: "errors.emailDeliveryPasswordRequired",
    }),
  refused: (problem: SmtpProblemKind) =>
    apiError("CONFLICT", "EMAIL_DELIVERY_REFUSED", {
      message: `The mail server did not accept these settings (${problem}).`,
      i18nKey: `errors.emailDelivery.${problem}`,
    }),
  tooManyTries: () =>
    apiError("TOO_MANY_REQUESTS", "EMAIL_DELIVERY_TOO_MANY_TRIES", {
      message: "Too many tries. Wait a few minutes.",
      i18nKey: "errors.emailDelivery.tooManyTries",
    }),
};
