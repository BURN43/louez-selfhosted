/**
 * The mail providers offered by name, with their own published server data
 * (checked January 2027):
 * - IONOS: ionos.de/hilfe, "Serverinformationen für IMAP, POP3 und SMTP"
 * - STRATO: strato.de/faq, "Servereinstellungen für STRATO E-Mail"
 * - Gmail: support.google.com/mail/answer/7104828
 * - Microsoft 365: learn.microsoft.com, "set up a multifunction device or
 *   application to send email" (SMTP AUTH client submission)
 */
export const EMAIL_PROVIDERS = [
  { id: "ionos", label: "IONOS", host: "smtp.ionos.de", port: 465 },
  { id: "strato", label: "STRATO", host: "smtp.strato.de", port: 465 },
  { id: "gmail", label: "Gmail", host: "smtp.gmail.com", port: 465 },
  { id: "microsoft", label: "Microsoft 365", host: "smtp.office365.com", port: 587 },
  { id: "other", label: null, host: "", port: 587 },
] as const;

export type EmailProviderId = (typeof EMAIL_PROVIDERS)[number]["id"];

export const isEmailProviderId = (value: unknown): value is EmailProviderId =>
  EMAIL_PROVIDERS.some((provider) => provider.id === value);

export const providerOf = (id: EmailProviderId) =>
  EMAIL_PROVIDERS.find((provider) => provider.id === id) ?? EMAIL_PROVIDERS[4];

export const providerIdOfHost = (host: string | undefined): EmailProviderId =>
  EMAIL_PROVIDERS.find((provider) => provider.host === host)?.id ?? "other";
