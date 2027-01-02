/** A day of the rental as the period fields write it: "Fr., 8. Jan.", "Fri, Jan 8". */
export const formatPeriodDay = (date: Date, locale: string, timeZone?: string): string =>
  new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone,
  }).format(date);
