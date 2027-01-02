import { type ConsentServiceId, getConsentService } from "./services";

/** Raise it when a service changes what it does with the data: everyone is asked again. */
export const CONSENT_VERSION = 1;
const ASK_AGAIN_AFTER_MONTHS = 12;

/** The visitor's choice, kept in their browser only. */
export interface ConsentRecord {
  version: number;
  /** ISO date of the choice. */
  at: string;
  /** Every service the visitor was asked about; one that is missing is asked for. */
  asked: string[];
  accepted: string[];
}

export const consentStorageKey = (storeId: string): string => `louez_consent:${storeId}`;

const isStringList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((entry) => typeof entry === "string");

/** The stored choice, or null when there is none that still counts. */
export const parseConsentRecord = (raw: string | null, now: Date): ConsentRecord | null => {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  const { version, at, asked, accepted } = value as Partial<Record<keyof ConsentRecord, unknown>>;
  if (version !== CONSENT_VERSION || typeof at !== "string") return null;
  if (!isStringList(asked) || !isStringList(accepted)) return null;

  const end = new Date(at);
  end.setMonth(end.getMonth() + ASK_AGAIN_AFTER_MONTHS);
  // An invalid date compares false, and so asks again.
  return now < end ? { version, at, asked, accepted } : null;
};

/**
 * The record after the visitor answered for `offered`. Answering for some
 * services only (a map's "always load") leaves the rest as it was, its date too.
 */
export const withConsentChoice = (
  record: ConsentRecord | null,
  { offered, accepted, now }: { offered: string[]; accepted: string[]; now: Date },
): ConsentRecord => {
  const others = (ids: string[] = []) => ids.filter((id) => !offered.includes(id));
  const keepsDate = record !== null && others(record.asked).length > 0;
  return {
    version: CONSENT_VERSION,
    at: keepsDate ? record.at : now.toISOString(),
    asked: [...others(record?.asked), ...offered],
    accepted: [...others(record?.accepted), ...accepted],
  };
};

/** Takes away what a service left in this browser, as far as the page can reach it. */
export const removeServiceData = (ids: readonly ConsentServiceId[]): void => {
  const prefixes = ids.flatMap((id) => getConsentService(id).storagePrefixes ?? []);
  const isTheirs = (name: string) => prefixes.some((prefix) => name.startsWith(prefix));
  try {
    for (const storage of [window.localStorage, window.sessionStorage]) {
      for (const key of Object.keys(storage)) if (isTheirs(key)) storage.removeItem(key);
    }
    const host = window.location.hostname;
    for (const cookie of document.cookie.split(";")) {
      const name = cookie.split("=")[0]?.trim() ?? "";
      if (!name || !isTheirs(name)) continue;
      document.cookie = `${name}=; Max-Age=0; Path=/`;
      document.cookie = `${name}=; Max-Age=0; Path=/; Domain=${host}`;
    }
  } catch {
    // A browser that blocks its storage holds nothing to remove.
  }
};
