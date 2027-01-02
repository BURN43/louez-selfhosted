/** A number read on an item with its unit, as the reader writes it: "12.500 km", "850,5 h". */
export const formatReading = (
  value: string | number,
  unit: string | null | undefined,
  locale: string,
): string =>
  [
    // A narrow space groups the thousands in French: the PDFs' font has no such glyph.
    new Intl.NumberFormat(locale).format(Number(value)).replace(/\u00A0|\u202F/g, " "),
    unit,
  ]
    .filter(Boolean)
    .join(" ");
