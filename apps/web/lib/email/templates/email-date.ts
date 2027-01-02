import { formatEmailDateInStoreTimezone } from "../date-time";
import { getDateFormatPatterns, type EmailLocale } from "../i18n";

interface StoreClock {
  locale: EmailLocale;
  storeTimezone?: string | null;
  storeCountry?: string | null;
}

/** A moment of the rental in the store's time zone: whole in the text, `short` in a subject. */
export const emailDate = (
  date: Date,
  { locale, storeTimezone, storeCountry }: StoreClock,
  pattern: "full" | "short" = "full",
): string =>
  formatEmailDateInStoreTimezone(
    date,
    locale,
    getDateFormatPatterns(locale)[pattern],
    storeTimezone,
    storeCountry,
  );

/** What `{start}` and `{end}` read, in the text and in the subject. */
export const periodValues = (
  { startDate, endDate }: { startDate?: Date; endDate?: Date },
  clock: StoreClock,
) => {
  const values = (pattern: "full" | "short") => ({
    ...(startDate && { start: emailDate(startDate, clock, pattern) }),
    ...(endDate && { end: emailDate(endDate, clock, pattern) }),
  });
  return { values: values("full"), subjectValues: values("short") };
};
