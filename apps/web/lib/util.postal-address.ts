import { getCountryLocale } from "@/lib/i18n/store-locale";

/** The parts of a store's one-line address; only what could be told apart. */
export interface PostalAddressParts {
  street: string;
  postalCode: string | null;
  city: string | null;
}

/** Countries that write the postal code right before the town, and its shape there. */
const POSTAL_CODES: Readonly<Record<string, string>> = {
  AT: "\\d{4}",
  BE: "\\d{4}",
  CH: "\\d{4}",
  DE: "\\d{5}",
  ES: "\\d{5}",
  FR: "\\d{5}",
  IT: "\\d{5}",
  LI: "\\d{4}",
  LU: "\\d{4}",
  MC: "\\d{5}",
  NL: "\\d{4}\\s?[A-Z]{2}",
  PL: "\\d{2}-\\d{3}",
  PT: "\\d{4}-\\d{3}",
  SM: "\\d{5}",
};

const TOWN_PATTERN = /^\p{L}[\p{L}\p{M} .'’()/-]{1,59}$/u;

/** The country's names an address may end with: its own, English and French. */
const countryNames = (country: string): string[] =>
  [...new Set([getCountryLocale(country) ?? "en", "en", "fr", "de"])].flatMap(
    (locale) => new Intl.DisplayNames([locale], { type: "region" }).of(country) ?? [],
  );

const withoutCountry = (text: string, country: string): string => {
  const lower = text.toLowerCase();
  const name = countryNames(country).find((entry) => lower.endsWith(` ${entry.toLowerCase()}`));
  return name ? text.slice(0, -name.length).trim() : text;
};

/**
 * Splits a store's address, which is stored as the one line the owner typed or
 * picked ("Hafenstr. 1, 50667 Köln, Deutschland"). Only countries that write
 * "postal code town" are read; anything doubtful stays whole in `street`, as a
 * wrong town in a page title is worse than none.
 */
export const parsePostalAddress = (
  address: string | null | undefined,
  country: string | null | undefined,
): PostalAddressParts | null => {
  const text = address?.replace(/[^\S\n]+/g, " ").trim();
  if (!text) return null;

  const whole: PostalAddressParts = {
    street: text.replace(/\s*\n\s*/g, ", "),
    postalCode: null,
    city: null,
  };
  const code = country?.toUpperCase() ?? "";
  const shape = Object.hasOwn(POSTAL_CODES, code) ? POSTAL_CODES[code] : null;
  if (!shape) return whole;

  const match = [
    ...text.matchAll(new RegExp(`(?:^|[\\s,])(?:[A-Z]{1,2}-)?(${shape})[ ]+([^,\\n\\d]+)`, "g")),
  ].at(-1);
  if (!match) return whole;

  const city = withoutCountry(match[2].trim(), code)
    .replace(/\s+cedex$/i, "")
    // "20121 Milano MI": the province is not part of the town.
    .replace(code === "IT" ? /\s+\(?[A-Z]{2}\)?$/ : /$^/, "")
    .trim();
  if (!TOWN_PATTERN.test(city)) return whole;

  const street = text
    .slice(0, match.index)
    .replace(/\s*\n\s*/g, ", ")
    .replace(/[\s,]+$/, "");
  return { street, postalCode: match[1], city };
};
