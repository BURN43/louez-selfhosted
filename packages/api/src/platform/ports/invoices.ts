import type {
  CorrectInvoiceInput,
  InvoiceCorrectionDraft,
  InvoiceCorrectionPreview,
  InvoiceDraft,
  InvoiceNumbering,
  InvoiceSupplementDraft,
  InvoiceSupplementInput,
  RecheckInvoiceTransmissionOutput,
  UpdateInvoiceNumberingInput,
} from "../../contracts/invoices";

/** The invoices the store issues, lent by the app (apps/web lib/api/invoices-port.ts). */
export interface InvoicesPort {
  /**
   * Issues the invoice of each paid payment of the reservation that has none; in
   * Germany, the reservation's one invoice. Throws `invoiceErrors.invoicingDisabled`,
   * `invoiceErrors.notReady`.
   */
  generateForReservation: (input: {
    storeId: string;
    reservationId: string;
    /** Overrides the store's setting on sending them to the customer. */
    sendToCustomer?: boolean;
  }) => Promise<{ generatedCount: number }>;
  /** What a German reservation's invoice would say, and what it still misses. */
  getDraft: (input: { storeId: string; reservationId: string }) => Promise<InvoiceDraft>;
  /**
   * Issues the invoice that cancels a German one, its corrections with it. Throws `invoiceErrors.notFound`,
   * `invoiceErrors.alreadyCancelled`.
   */
  cancel: (input: { storeId: string; invoiceId: string }) => Promise<{ number: string }>;
  getCorrectionDraft: (input: {
    storeId: string;
    invoiceId: string;
  }) => Promise<InvoiceCorrectionDraft>;
  /** Throws `invoiceErrors.correctionAmount`, and as `cancel` does. */
  previewCorrection: (
    input: CorrectInvoiceInput & { storeId: string },
  ) => Promise<InvoiceCorrectionPreview>;
  /** Issues the correction that lowers a German invoice. Throws as `previewCorrection` does. */
  correct: (input: CorrectInvoiceInput & { storeId: string }) => Promise<{ number: string }>;
  getSupplementDraft: (input: {
    storeId: string;
    reservationId: string;
  }) => Promise<InvoiceSupplementDraft>;
  previewSupplement: (input: InvoiceSupplementInput & { storeId: string }) => Promise<InvoiceDraft>;
  /** Issues a later charge beside the booking's invoice. Throws `invoiceErrors.notReady`. */
  issueSupplement: (
    input: InvoiceSupplementInput & { storeId: string },
  ) => Promise<{ number: string }>;
  getNumbering: (input: { storeId: string }) => Promise<InvoiceNumbering>;
  /** Throws `invoiceErrors.prefixTaken`, `invoiceErrors.numberTaken`. */
  updateNumbering: (
    input: UpdateInvoiceNumberingInput & { storeId: string },
  ) => Promise<InvoiceNumbering>;
  /**
   * Sends an invoice still to transmit, reads the platform's latest statuses,
   * and answers where the invoice stands. Throws `invoiceErrors.notFound`.
   */
  recheckTransmission: (input: {
    storeId: string;
    invoiceId: string;
  }) => Promise<RecheckInvoiceTransmissionOutput>;
}

/** A supplier's invoice the store answers. */
export interface ReceivedInvoiceRef {
  storeId: string;
  receivedInvoiceId: string;
}

/**
 * The store's answers to the invoices it receives, posted to the invoicing
 * platform by the app (apps/web lib/api/purchase-invoices-port.ts), which logs
 * a failure and revalidates the inbox. Accepting and refusing are legally
 * binding. Each throws `purchaseInvoiceErrors`.
 */
export interface PurchaseInvoicesPort {
  /** Posts `fr:204`: the store received the invoice. */
  acknowledge: (invoice: ReceivedInvoiceRef) => Promise<void>;
  /** Posts `fr:205`: the store accepts it. */
  accept: (invoice: ReceivedInvoiceRef) => Promise<void>;
  /** Posts `fr:210`: the store refuses it, with its reason. */
  refuse: (invoice: ReceivedInvoiceRef & { reason?: string }) => Promise<void>;
  /** Reads the latest received invoices and statuses, without waiting for the cron. */
  sync: () => Promise<void>;
}
