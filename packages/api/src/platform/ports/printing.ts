import type { PrintDocumentType } from "../../contracts/printing";
import type { PrintTarget } from "../../services/printing";

interface PrintedDocument {
  /** Shown in the printer's queue: what it is, never whose. */
  title: string;
  pdf: Buffer;
}

/** The store's documents as PDFs, for its printers. */
export interface PrintingPort {
  /** The store's own document, as it is kept; null when the store has none such. */
  document: (input: {
    storeId: string;
    documentType: PrintDocumentType;
    ids: string[];
    target: PrintTarget;
  }) => Promise<PrintedDocument | null>;
  /** One page that shows whether this printer keeps the real size. */
  test: (target: PrintTarget) => Promise<PrintedDocument>;
}
