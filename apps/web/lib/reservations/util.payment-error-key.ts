import { isApiError } from "@louez/api/platform/errors";

/**
 * The dashboard's text for a refund given by hand or a deposit return that was
 * not recorded, or a payment that was not cancelled (`refundManualPayment`,
 * `returnDeposit`, `cancelPayment`, through the shared writers): a record not
 * found, an archived reservation, a reservation being changed at that moment
 * (its own text, as elsewhere in the dashboard), a deposit return above the
 * balance, why a payment stays as it is, an amount with more decimals than its
 * currency allows, a currency Louez does not count, or else the amount.
 */
export function paymentErrorKey(error: unknown): string {
  if (!isApiError(error)) return "errors.invalidAmount";
  const { code } = error.data;
  const details = (error.data as { details?: { decimals?: unknown } }).details;
  switch (code) {
    case "PAYMENT_NOT_FOUND":
      return "errors.paymentNotFound";
    case "PAYMENT_ALREADY_CANCELLED":
      return "errors.paymentAlreadyCancelled";
    case "PAYMENT_NOT_CANCELLABLE":
    case "PAYMENT_STRIPE_NOT_CANCELLABLE":
      return "errors.paymentNotCancellable";
    case "PAYMENT_INVOICED":
      return "errors.paymentInvoiced";
    case "PAYMENT_HAS_REFUND":
      return "errors.paymentHasRefund";
    case "PAYMENT_DEPOSIT_RETURNED":
      return "errors.paymentDepositReturned";
    case "RESERVATION_NOT_FOUND":
      return "errors.reservationNotFound";
    case "RESERVATION_ARCHIVED":
      return "errors.reservationArchived";
    case "RESERVATION_BUSY":
      return "errors.reservationStatusChanged";
    case "DEPOSIT_RETURN_EXCEEDS_BALANCE":
      return "errors.amountExceedsDeposit";
    case "REFUND_CURRENCY_NOT_SUPPORTED":
    case "PAYMENT_CURRENCY_NOT_SUPPORTED":
      return "errors.currencyNotSupportedForPayments";
    case "REFUND_AMOUNT_INVALID":
    case "DEPOSIT_RETURN_AMOUNT_INVALID":
      // With the currency's decimals: a well-formed amount, too precise.
      return typeof details?.decimals === "number"
        ? "errors.amountTooPrecise"
        : "errors.invalidAmount";
    default:
      return "errors.invalidAmount";
  }
}
