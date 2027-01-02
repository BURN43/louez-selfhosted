import type {
  RentalContractAbroad,
  RentalContractSection,
  RentalContractTemplate,
  RentalContractValues,
  StoredRentalContractTemplate,
} from "@louez/types";

/**
 * The store's rental terms as text: what stands behind each name in square
 * brackets, and the HTML the contract and the storefront print. The terms are
 * German, as the law they follow, whatever the reader's language.
 */

/** The names a text may hold in square brackets. */
export const RENTAL_CONTRACT_PLACEHOLDERS = [
  "Firma",
  "Mindestalter",
  "Miete gesamt",
  "Kaution",
  "Nutzungsgebiet",
  "Eigene Ausgaben bis",
  "Zuschlag je Tag",
  "Tagespreis",
  "Reinigungspauschale",
  "Absagefrist",
  "Kosten späte Absage",
  "Versicherungsumfang",
  "Selbstbeteiligung",
  "Zusatzfahrer",
] as const;

export type RentalContractPlaceholder = (typeof RENTAL_CONTRACT_PLACEHOLDERS)[number];

/** The values a store sets on the page, by the name its texts use. */
export const RENTAL_CONTRACT_VALUE_PLACEHOLDERS: Readonly<
  Record<keyof RentalContractValues, RentalContractPlaceholder>
> = {
  cleaningFee: "Reinigungspauschale",
  minimumAge: "Mindestalter",
  lateReturnDays: "Zuschlag je Tag",
  freeCancellationHours: "Absagefrist",
  lateCancellationDays: "Kosten späte Absage",
  abroad: "Nutzungsgebiet",
  ownExpenses: "Eigene Ausgaben bis",
  insuranceScope: "Versicherungsumfang",
  excess: "Selbstbeteiligung",
};

/** What one booking adds to the terms. Without it, the texts speak in general. */
export interface RentalContractBooking {
  rentTotal: string;
  deposit: string;
  /** One day of everything rented; null when something is not rented by the day. */
  dailyPrice: string | null;
  categoryIds: readonly string[];
  /** Who else may drive, by name; null when the booking has no additional driver. */
  extraDrivers: readonly string[] | null;
}

interface RenderOptions {
  /** The store's name, owner and address in one line; null while the store gave none. */
  company: string | null;
  currency: string;
  booking: RentalContractBooking | null;
}

const PLACEHOLDER_PATTERN = /\[([^[\]\n]+)\]/g;

const isPlaceholder = (name: string): name is RentalContractPlaceholder =>
  (RENTAL_CONTRACT_PLACEHOLDERS as readonly string[]).includes(name);

const ABROAD_TEXTS: Record<RentalContractAbroad, string> = {
  forbidden: "nur in Deutschland erlaubt. Fahrten ins Ausland sind nicht gestattet",
  on_request:
    "in Deutschland erlaubt. Fahrten ins Ausland brauchen vorher die Zustimmung des Vermieters",
  allowed: "in Deutschland und im Ausland erlaubt",
};

const dailyPrices = (count: number) => (count === 1 ? "einen Tagespreis" : `${count} Tagespreise`);

const placeholderValues = (
  values: RentalContractValues,
  { company, currency, booking }: RenderOptions,
): Record<RentalContractPlaceholder, string | null> => {
  const money = (amount: string | null) =>
    amount === null
      ? null
      : new Intl.NumberFormat("de-DE", { style: "currency", currency }).format(Number(amount));
  const shownAtBooking = "den bei der Buchung angezeigten Betrag";
  const sumOfDailyPrices = "Summe der Tagespreise der gemieteten Artikel";
  // More than one daily price: the amount in brackets is that of one.
  const each = values.lateReturnDays === 1 && values.lateCancellationDays === 1 ? "" : "je ";
  return {
    Firma: company,
    Mindestalter: values.minimumAge === null ? null : `${values.minimumAge} Jahre`,
    "Miete gesamt": booking ? money(booking.rentTotal) : shownAtBooking,
    Kaution: booking ? money(booking.deposit) : shownAtBooking,
    Nutzungsgebiet: ABROAD_TEXTS[values.abroad],
    "Eigene Ausgaben bis": money(values.ownExpenses),
    "Zuschlag je Tag": dailyPrices(values.lateReturnDays),
    Tagespreis: booking?.dailyPrice ? `${each}${money(booking.dailyPrice)}` : sumOfDailyPrices,
    Reinigungspauschale: money(values.cleaningFee),
    Absagefrist:
      values.freeCancellationHours === null
        ? null
        : values.freeCancellationHours === 1
          ? "eine Stunde"
          : `${values.freeCancellationHours} Stunden`,
    "Kosten späte Absage": dailyPrices(values.lateCancellationDays),
    Versicherungsumfang: values.insuranceScope,
    Selbstbeteiligung: money(values.excess),
    Zusatzfahrer:
      booking && !booking.extraDrivers
        ? null
        : booking?.extraDrivers?.join(", ") || "Name laut Buchung",
  };
};

/** A stored version as the code reads it, whichever way it named the additions' categories. */
export const fromStoredRentalContract = (
  stored: StoredRentalContractTemplate,
): RentalContractTemplate => ({
  ...stored,
  additions: stored.additions.map(({ categoryId, categoryIds, ...addition }) => ({
    ...addition,
    categoryIds: categoryIds ?? (categoryId ? [categoryId] : []),
  })),
});

/** The names in brackets a text holds: the ones it may use, and the others. */
export function rentalContractPlaceholdersIn(text: string): {
  known: RentalContractPlaceholder[];
  unknown: string[];
} {
  const names = [
    ...new Set([...text.matchAll(PLACEHOLDER_PATTERN)].map((match) => match[1] ?? "")),
  ];
  return {
    known: names.filter(isPlaceholder),
    unknown: names.filter((name) => !isPlaceholder(name)),
  };
}

export type RentalContractInsurance = "open" | "no" | "yes";
const INSURANCE_SECTIONS: Record<string, RentalContractInsurance> = {
  insurance: "yes",
  no_insurance: "no",
};

/** Whether the store insures what it rents out: "open" until it said so, and then nothing prints. */
export const rentalContractInsurance = ({
  sections,
}: RentalContractTemplate): RentalContractInsurance =>
  INSURANCE_SECTIONS[sections.find((s) => s.enabled && INSURANCE_SECTIONS[s.key])?.key ?? ""] ??
  "open";

/** The sections with the one of this answer switched on, the other off. */
export const withRentalContractInsurance = (
  sections: readonly RentalContractSection[],
  answer: RentalContractInsurance,
): RentalContractSection[] =>
  sections.map((section) => {
    const own = INSURANCE_SECTIONS[section.key];
    return own ? { ...section, enabled: own === answer } : section;
  });

/** Whether the list of sections shows this one: of the insurance, only the answer given. */
export const isRentalContractSectionListed = ({ key, enabled }: RentalContractSection) =>
  enabled || !INSURANCE_SECTIONS[key];

/** The values the printed sections use and the store has not set. */
export function missingRentalContractValues(
  template: RentalContractTemplate,
): Array<keyof RentalContractValues> {
  const used = new Set(
    [...template.sections, ...template.additions]
      .filter((section) => section.enabled)
      .flatMap((section) => rentalContractPlaceholdersIn(section.text).known),
  );
  return (
    Object.keys(RENTAL_CONTRACT_VALUE_PLACEHOLDERS) as Array<keyof RentalContractValues>
  ).filter(
    (key) => template.values[key] === null && used.has(RENTAL_CONTRACT_VALUE_PLACEHOLDERS[key]),
  );
}

const escapeHtml = (text: string) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

/** One section's HTML; empty when every part of it waits for a value. */
function sectionHtml(
  section: RentalContractSection,
  title: string,
  values: Record<RentalContractPlaceholder, string | null>,
): string {
  /** The text with its values, or null when it needs one that is not set. */
  const fill = (text: string): string | null => {
    let complete = true;
    const filled = text.replace(PLACEHOLDER_PATTERN, (source, name: string) => {
      if (!isPlaceholder(name)) return source;
      const value = values[name];
      if (value === null) complete = false;
      return value ?? "";
    });
    return complete ? escapeHtml(filled) : null;
  };

  const parts: string[] = [];
  for (const block of section.text.replace(/\r\n?/g, "\n").split(/\n\s*\n/)) {
    const lines = block
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    const isItem = (line: string) => line.startsWith("- ");
    const paragraph = fill(lines.filter((line) => !isItem(line)).join("\n"));
    if (paragraph) parts.push(`<p>${paragraph.replaceAll("\n", "<br>")}</p>`);
    const items = lines.filter(isItem).flatMap((line) => fill(line.slice(2).trim()) ?? []);
    if (items.length > 0) {
      parts.push(`<ul>${items.map((item) => `<li>${item}</li>`).join("")}</ul>`);
    }
  }
  return parts.length > 0 ? `<h3>${escapeHtml(title)}</h3>${parts.join("")}` : "";
}

/**
 * The terms as HTML. With a booking, they print its amounts and only the
 * additions of its categories; without one, the additions all come, as the
 * storefront's terms page shows them. A paragraph that needs a value the
 * store has not set is left out.
 */
export function rentalContractHtml(template: RentalContractTemplate, options: RenderOptions) {
  const values = placeholderValues(template.values, options);
  const { booking } = options;
  let number = 0;
  const sections = template.sections
    .filter((section) => section.enabled)
    .flatMap((section) => {
      const html = sectionHtml(section, `${number + 1}. ${section.title}`, values);
      if (!html) return [];
      number += 1;
      return [html];
    });
  const additions = template.additions
    .filter(
      (addition) =>
        addition.enabled &&
        addition.categoryIds.length > 0 &&
        (!booking || addition.categoryIds.some((id) => booking.categoryIds.includes(id))),
    )
    .map((addition) => sectionHtml(addition, addition.title, values));
  return [...sections, ...additions].join("");
}
