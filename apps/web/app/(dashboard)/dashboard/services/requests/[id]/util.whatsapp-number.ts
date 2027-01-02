import { normalizePhoneNumber } from "@/lib/sms/phone";

/** The number as `wa.me` takes it: digits with the country's code, read from the store's country. */
export const toInternationalNumber = (phone: string, country?: string): string | null =>
  normalizePhoneNumber(phone, country)?.replace(/\D/g, "") || null;
