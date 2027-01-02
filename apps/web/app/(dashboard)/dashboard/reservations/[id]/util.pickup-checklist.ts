import type { ContractSignatureMode } from "@louez/types";

export interface PickupChecklistInput {
  rentalAmount: number;
  rentalPaid: number;
  depositAmount: number;
  depositCollected: number;
  /** A card hold on the deposit that has not expired: it covers the deposit. */
  hasActiveAuthorization: boolean;
  contractSigned: boolean;
  contractSignatureMode: ContractSignatureMode;
  /**
   * The store marks reservations prepared and nobody marked this one: a
   * warning only, as it is often prepared at the counter.
   */
  notPrepared?: boolean;
  /** The store checks identity documents and nobody confirmed this customer's: a warning only. */
  identityUnchecked?: boolean;
  /** Ended long ago (`isReservationCatchUp`): a signature the store requires warns, and no longer blocks. */
  catchUp?: boolean;
}

export interface PickupChecklist {
  rental: { shown: boolean; done: boolean; remaining: number };
  deposit: { shown: boolean; done: boolean; remaining: number; authorized: boolean };
  /**
   * `shown`: the store asks for a signature (not "optional"); `warned`: it is
   * still missing; `blocking`: the store refuses the pickup until it is signed.
   */
  contract: { shown: boolean; done: boolean; warned: boolean; blocking: boolean };
  /** `warned`: the store tracks preparation and this one is not marked prepared. */
  preparation: { warned: boolean };
  /** `warned`: the store checks identity documents and this one was not confirmed. */
  identity: { warned: boolean };
  /** Something the pickup dialog warns about is still to settle. */
  hasWarnings: boolean;
  /** The dialog's "Je comprends et souhaite continuer…" box is needed. */
  needsAcknowledgement: boolean;
}

/** The rental and the deposit are both open: one button takes the two. */
export const isBothDue = ({ rental, deposit }: Pick<PickupChecklist, "rental" | "deposit">) =>
  rental.shown && !rental.done && deposit.shown && !deposit.done;

const toHundredths = (amount: number) => Math.round(amount * 100);

/**
 * What is left before handing the rental over, read the same way by the action
 * card ("Avant le retrait"), the pickup dialog, the mobile action bar and the
 * list: the rental to settle, the deposit to collect, the contract to sign.
 */
export const getPickupChecklist = ({
  rentalAmount,
  rentalPaid,
  depositAmount,
  depositCollected,
  hasActiveAuthorization,
  contractSigned,
  contractSignatureMode,
  notPrepared = false,
  identityUnchecked = false,
  catchUp = false,
}: PickupChecklistInput): PickupChecklist => {
  const rentalRemaining = Math.max(0, toHundredths(rentalAmount) - toHundredths(rentalPaid)) / 100;
  const depositRemaining =
    Math.max(0, toHundredths(depositAmount) - toHundredths(depositCollected)) / 100;
  const depositCollectedInFull = depositAmount > 0 && depositRemaining === 0;
  const depositDone = depositAmount <= 0 || depositCollectedInFull || hasActiveAuthorization;

  const contractWarned = !contractSigned && contractSignatureMode !== "optional";
  const contractBlocking = contractWarned && contractSignatureMode === "required" && !catchUp;
  const rentalWarned = rentalRemaining > 0;
  const depositWarned = !depositDone;

  return {
    rental: { shown: rentalAmount > 0, done: !rentalWarned, remaining: rentalRemaining },
    deposit: {
      shown: depositAmount > 0,
      done: depositDone,
      remaining: depositRemaining,
      authorized: !depositCollectedInFull && hasActiveAuthorization,
    },
    contract: {
      shown: contractSignatureMode !== "optional",
      done: contractSigned,
      warned: contractWarned,
      blocking: contractBlocking,
    },
    preparation: { warned: notPrepared },
    identity: { warned: identityUnchecked },
    hasWarnings:
      rentalWarned || depositWarned || contractWarned || notPrepared || identityUnchecked,
    needsAcknowledgement:
      rentalWarned ||
      depositWarned ||
      notPrepared ||
      identityUnchecked ||
      (contractWarned && !contractBlocking),
  };
};
