import { type Locale, defaultLocale, isLocale } from "@/i18n/config";

/**
 * The language a store in each country speaks by default: its storefront's
 * (`resolveStoreLocale`) and its e-mails' (`getLocaleFromCountry`).
 *
 * Four of these countries speak several of the app's languages. A country code
 * cannot tell Zürich from Geneva, so each keeps the one language its stores'
 * e-mails are already written in, and a store in another region picks its own
 * in the online store editor: BE and CH French, LU French (its language of
 * business and law), CA English (the first language of three in four).
 */
const COUNTRY_LOCALES: ReadonlyMap<string, Locale> = new Map<string, Locale>([
  ["FR", "fr"],
  ["BE", "fr"],
  ["CH", "fr"],
  ["LU", "fr"],
  ["MC", "fr"],
  ["DE", "de"],
  ["AT", "de"],
  ["LI", "de"],
  ["ES", "es"],
  ["MX", "es"],
  ["AR", "es"],
  ["CO", "es"],
  ["CL", "es"],
  ["IT", "it"],
  ["SM", "it"],
  ["NL", "nl"],
  ["PL", "pl"],
  ["PT", "pt"],
  ["BR", "pt"],
  ["CN", "zh"],
  ["JP", "ja"],
  ["RU", "ru"],
  ["ID", "id"],
  ["KR", "ko"],
  ["GB", "en"],
  ["US", "en"],
  ["CA", "en"],
  ["AU", "en"],
  ["NZ", "en"],
  ["IE", "en"],
]);

/** The language of a country (ISO 3166-1 alpha-2), or null when none is mapped. */
export const getCountryLocale = (country: string | null | undefined): Locale | null =>
  COUNTRY_LOCALES.get(country?.trim().toUpperCase() ?? "") ?? null;

/**
 * The language a storefront speaks when the visitor asks for none, which is how
 * search engines read it: the owner's choice, else the country's language, else
 * the app's default. The request config, llms.txt and the SEO helpers all
 * resolve it here, so a page, its metadata and its files agree.
 */
export const resolveStoreLocale = (
  settings: { locale?: string | null; country?: string | null } | null | undefined,
): Locale => {
  const chosen = settings?.locale;
  return isLocale(chosen) ? chosen : (getCountryLocale(settings?.country) ?? defaultLocale);
};
