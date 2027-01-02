import type { CreateIncidentInput, IncidentKind } from "@louez/validations";

export type IncidentUsability = NonNullable<CreateIncidentInput["usability"]>;

const DAY = 24 * 60 * 60 * 1000;

/** The rent of the full days left after the problem, for one item. */
export const rentLeft = (rent: number, startDate: Date, endDate: Date, occurredAt: Date) => {
  const days = Math.max(1, Math.ceil((endDate.getTime() - startDate.getTime()) / DAY));
  const left = Math.floor((endDate.getTime() - occurredAt.getTime()) / DAY);
  return (rent * Math.min(days, Math.max(0, left))) / days;
};

/** What the contract's terms make of a problem; the member decides. */
export const suggestConsequences = (
  kind: IncidentKind,
  isWholeItem: boolean,
  usability: IncidentUsability,
): Pick<CreateIncidentInput, "isBlocked" | "rentDecision" | "depositDecision"> => {
  if (kind === "defect") {
    return {
      isBlocked: usability === "unusable",
      rentDecision:
        usability === "unusable" ? "ended" : usability === "limited" ? "reduced" : "unchanged",
      depositDecision: "unchanged",
    };
  }
  if (kind === "accident") {
    return { isBlocked: true, rentDecision: "open", depositDecision: "held" };
  }
  const isGone = kind === "theft" || isWholeItem;
  return {
    isBlocked: isGone,
    rentDecision: isGone ? "ended" : "unchanged",
    depositDecision: "held",
  };
};
