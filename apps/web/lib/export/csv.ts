/**
 * RFC 4180 compliant CSV generator.
 *
 * - Uses CRLF line endings
 * - Escapes fields containing commas, double-quotes, or newlines
 * - Prepends UTF-8 BOM for Excel compatibility
 * - Neutralises cells a spreadsheet would run as a formula
 */

const BOM = '\uFEFF'

const FORMULA_TRIGGER = /^[=+\-@\t\r]/
const NEGATIVE_NUMBER = /^-\d+(?:[.,]\d+)?$/

/**
 * Exported cells carry text typed by customers and merchants. A spreadsheet
 * evaluates a cell starting with `=`, `+`, `-` or `@`: a leading apostrophe
 * makes it plain text, which also keeps the "+" of a phone number. A negative
 * amount ("-12.50") cannot carry a formula and stays a number.
 */
export function neutralizeFormula(field: string): string {
  if (!FORMULA_TRIGGER.test(field) || NEGATIVE_NUMBER.test(field)) return field
  return `'${field}`
}

function escapeField(field: string, separator: string): string {
  const safe = neutralizeFormula(field)
  if (safe.includes(separator) || safe.includes('"') || safe.includes('\n') || safe.includes('\r')) {
    return `"${safe.replace(/"/g, '""')}"`
  }
  return safe
}

/** `12.50`, as amounts and rates are exported; never an identifier like `1.2.3`. */
const DECIMAL = /^-?\d+\.\d+$/

/**
 * With `german`, as a German spreadsheet reads a CSV: semicolons between the
 * columns and decimal commas. Opened there, a file with commas is one column.
 */
export function generateCsv(
  headers: string[],
  rows: string[][],
  { german = false }: { german?: boolean } = {}
): string {
  const separator = german ? ';' : ','
  const toLine = (row: string[]) =>
    row
      .map((field) => (german && DECIMAL.test(field) ? field.replace('.', ',') : field))
      .map((field) => escapeField(field, separator))
      .join(separator)
  const lines = [toLine(headers), ...rows.map(toLine)]
  return BOM + lines.join('\r\n')
}
