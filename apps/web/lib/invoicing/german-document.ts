/** The four documents a German store issues, as the dashboard, the journal and the customer name them. */
export type GermanDocumentType = "invoice" | "supplement" | "correction" | "cancellation";

interface IssuedRow {
  type: "invoice" | "credit_note";
  kind: "initial" | "complementary" | "credit_note";
}

/**
 * Which one a German store's `invoices` row is. A later charge and a correction are the
 * `complementary` ones of their type; a full cancellation is the plain `credit_note`.
 */
export const germanDocumentType = ({ type, kind }: IssuedRow): GermanDocumentType => {
  if (type === "invoice") return kind === "complementary" ? "supplement" : "invoice";
  return kind === "complementary" ? "correction" : "cancellation";
};

/** The invoices a cancellation undoes: a correction leaves its invoice standing. */
export const cancelledInvoiceIds = (
  rows: readonly (IssuedRow & { precedingInvoiceId: string | null })[],
): ReadonlySet<string> =>
  new Set(
    rows.flatMap((row) =>
      germanDocumentType(row) === "cancellation" ? (row.precedingInvoiceId ?? []) : [],
    ),
  );
