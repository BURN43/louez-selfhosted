export type MobileReservationStatusAction = "confirm" | "pickup" | "return";

interface MobileReservationQuickActionsInput {
  status: string;
  rentalRemaining: number;
  /** The deposit still to collect before the pickup; 0 when a hold covers it. */
  depositRemaining?: number;
  hasOnlinePaymentPending: boolean;
  /** Something of the ongoing rental can come back in part. */
  canReturnInPart: boolean;
}

/** The money the bar offers to record next, its amount prefilled. */
export interface MobileReservationPaymentAction {
  kind: "rental" | "deposit" | "both";
  amount: number;
}

interface MobileReservationQuickActions {
  showPaymentAction: boolean;
  paymentAction: MobileReservationPaymentAction | null;
  /** The partial return, beside the return, when no payment takes the bar. */
  showPartialReturnAction: boolean;
  statusAction: MobileReservationStatusAction | null;
}

export const getMobileReservationQuickActions = ({
  status,
  rentalRemaining,
  depositRemaining = 0,
  hasOnlinePaymentPending,
  canReturnInPart,
}: MobileReservationQuickActionsInput): MobileReservationQuickActions => {
  // A pending request with an online payment underway confirms itself when the
  // payment lands — there is nothing to accept manually.
  const statusAction =
    status === "confirmed"
      ? "pickup"
      : status === "ongoing"
        ? "return"
        : status === "pending" && !hasOnlinePaymentPending
          ? "confirm"
          : null;

  // Recording money belongs to the rental lifecycle, not to a request that
  // has not been accepted yet. Before the pickup, the rental and the deposit in
  // one go, or the one of them still open; then the status change alone.
  const canRecord =
    (statusAction === "pickup" || statusAction === "return") && !hasOnlinePaymentPending;
  const paymentAction: MobileReservationPaymentAction | null = !canRecord
    ? null
    : statusAction === "pickup" && rentalRemaining > 0 && depositRemaining > 0
      ? { kind: "both", amount: Math.round((rentalRemaining + depositRemaining) * 100) / 100 }
      : rentalRemaining > 0
        ? { kind: "rental", amount: rentalRemaining }
        : statusAction === "pickup" && depositRemaining > 0
          ? { kind: "deposit", amount: depositRemaining }
          : null;

  const showPaymentAction = paymentAction !== null;

  return {
    showPaymentAction,
    paymentAction,
    // Two actions at most share the bar: money owed comes first.
    showPartialReturnAction: statusAction === "return" && canReturnInPart && !showPaymentAction,
    statusAction,
  };
};
