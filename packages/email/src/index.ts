export { sendEmail } from "./send";
export {
  SMTP_PORTS,
  isEmailConfigured,
  refreshStoredSmtp,
  setStoredSmtpSource,
  smtpFromEnv,
  smtpProblemOf,
  verifySmtp,
} from "./transport";
export type { SmtpConfig, SmtpProblem } from "./transport";
export type { EmailLocale, EmailAttachment, SendEmailOptions } from "./types";
export { MagicLinkEmail } from "./templates/magic-link";
export { OTPEmail, getOtpEmailSubject } from "./templates/otp";
export type { OtpEmailPurpose } from "./templates/otp";
export { DeleteAccountEmail, getDeleteAccountEmailSubject } from "./templates/delete-account";
export { PasswordChangedEmail, getPasswordChangedEmailSubject } from "./templates/password-changed";
export type { PasswordChangedEvent } from "./templates/password-changed";
export { BaseLayoutSimple } from "./templates/base-layout-simple";
export {
  DEFAULT_PRIMARY_COLOR,
  LOUEZ_BRAND_COLOR,
  emailTheme,
  shell,
  styles,
} from "./templates/theme";

export { getEmailLocaleFromHeaders } from "./locale";
