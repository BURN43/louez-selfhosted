import {
  shortName,
  type CounterFormat,
  type CounterModel,
  type CounterMoney,
  type CounterPoint,
} from "./util.reservation-counter";

/**
 * The phone's reading of the counter: the same open points and the same
 * actions, in the order of the handover. The rental owed is a row of its own
 * (the wide counter has its Cash button for it), and what a store records by
 * hand is offered even far ahead: asking by link stays under "More".
 */

/** When each step of the handover was done; null while it is not. */
export interface HandoverSettled {
  identity: { at: Date; by: string | null } | null;
  rental: Date | null;
  deposit: Date | null;
  contract: Date | null;
  inspection: Date | null;
  returnInspection: Date | null;
}

interface RecordedPayment {
  type: string;
  status: string;
  paidAt?: Date | string | null;
  createdAt: Date | string;
}

interface RecordedInspection {
  createdAt: Date | string;
  signedAt?: Date | string | null;
}

export const readHandoverSettled = ({
  identity,
  payments,
  contractSignedAt,
  inspection,
  returnInspection,
}: {
  identity: { createdAt: Date | string; user?: { name?: string | null } | null } | null;
  payments: readonly RecordedPayment[];
  contractSignedAt: Date | string | null;
  inspection: RecordedInspection | null;
  returnInspection: RecordedInspection | null;
}): HandoverSettled => {
  const lastPaid = (...types: string[]) =>
    payments
      .filter((payment) => types.includes(payment.type) && payment.status === "completed")
      .map((payment) => new Date(payment.paidAt ?? payment.createdAt))
      .reduce<Date | null>((last, date) => (!last || date > last ? date : last), null);
  const inspectedAt = (recorded: RecordedInspection | null) =>
    recorded ? new Date(recorded.signedAt ?? recorded.createdAt) : null;
  return {
    identity: identity
      ? { at: new Date(identity.createdAt), by: shortName(identity.user?.name) }
      : null,
    rental: lastPaid("rental"),
    deposit: lastPaid("deposit", "deposit_capture"),
    contract: contractSignedAt ? new Date(contractSignedAt) : null,
    inspection: inspectedAt(inspection),
    returnInspection: inspectedAt(returnInspection),
  };
};

/** Said on the page itself, above the list: the customer's words, the money already in. */
const SAID_ABOVE = new Set(["note", "paid", "due"]);
/** What comes before the money: a date to settle, a dispute, a stock that does not fit. */
const LEADING = new Set(["date-request", "dispute", "stock"]);

const ownWords = (point: CounterPoint, { t, money }: CounterFormat, deposit: number) => {
  switch (point.id) {
    case "identity":
      return { ...point, label: t("phone.identity"), detail: t("phone.identityDetail") };
    case "contract":
      return {
        ...point,
        label: t("phone.contract"),
        detail: t(point.blocking ? "phone.notSignedRequired" : "phone.notSigned"),
        action: "sign-in-store" as const,
        actionLabel: t("phone.sign"),
        more: undefined,
        disabledReason: undefined,
      };
    case "deposit":
      return {
        ...point,
        label: t("phone.deposit", { amount: money(deposit) }),
        detail: t("phone.depositDue"),
        action: "record-deposit" as const,
        actionLabel: t("payment.record"),
        more: undefined,
        disabledReason: undefined,
      };
    case "inspection":
      return {
        ...point,
        detail: t(point.blocking ? "phone.inspectionRequired" : "phone.inspectionDetail"),
      };
    default:
      return point;
  }
};

/** A step once done: its time, and a way to open it again. */
const doneStep = (
  { t, isToday, time, dateTime }: CounterFormat,
  point: Pick<CounterPoint, "id" | "icon" | "label" | "action"> & { actionLabel?: string },
  done: string,
  at: Date | null,
): CounterPoint => ({
  actionLabel: t("counter.action.view"),
  ...point,
  detail: at ? t("phone.doneAt", { done, time: isToday(at) ? time(at) : dateTime(at) }) : done,
  done: true,
});

/** What is done stays in its place, with its time, and can be opened again. */
const doneSteps = (
  settled: HandoverSettled,
  figures: CounterMoney,
  format: CounterFormat,
): CounterPoint[] => {
  const { t, money } = format;
  const { deposit } = figures;
  const step = (
    point: Parameters<typeof doneStep>[1],
    done: string,
    at: Date | null,
  ): CounterPoint => doneStep(format, point, done, at);
  return [
    settled.identity &&
      step(
        {
          id: "identity",
          icon: "identity",
          label: t("phone.identity"),
          action: "uncheck-identity",
          actionLabel: t("phone.undo"),
        },
        settled.identity.by
          ? t("phone.identityCheckedBy", { name: settled.identity.by })
          : t("identity.checked"),
        settled.identity.at,
      ),
    figures.rentalTotal > 0 &&
      figures.rentalDue <= 0 &&
      step(
        {
          id: "rental",
          icon: "money",
          label: t("phone.rental", { amount: money(figures.rentalTotal) }),
          action: "view-payments",
        },
        t("payment.paid"),
        settled.rental,
      ),
    deposit.amount > 0 &&
      (deposit.collected >= deposit.amount || deposit.hasLiveHold) &&
      step(
        {
          id: "deposit",
          icon: "deposit",
          label: t("phone.deposit", { amount: money(deposit.amount) }),
          action: "view-deposit",
        },
        t(deposit.collected >= deposit.amount ? "phone.depositTaken" : "smartActions.authorized"),
        deposit.collected >= deposit.amount ? settled.deposit : null,
      ),
    settled.contract &&
      step(
        { id: "contract", icon: "contract", label: t("phone.contract"), action: "view-contract" },
        t("contract.signedBadge"),
        settled.contract,
      ),
    settled.inspection &&
      step(
        {
          id: "inspection",
          icon: "inspection",
          label: t("counter.point.departureInspection"),
          action: "start-departure-inspection",
        },
        t("phone.inspectionDone"),
        settled.inspection,
      ),
  ].filter((entry): entry is CounterPoint => Boolean(entry));
};

/** The day's fixed order: who, the money, the contract, the machine; then what else is left. */
const HANDOVER_ORDER = ["identity", "rental", "deposit", "contract", "inspection"];

export const phonePoints = ({
  status,
  model,
  figures,
  format,
  settled,
}: {
  status: string;
  model: CounterModel;
  figures: CounterMoney;
  format: CounterFormat;
  settled: HandoverSettled;
}): CounterPoint[] => {
  const beforeReturn = status === "confirmed" || status === "ongoing";
  const points = model.points
    .filter((point) => !(SAID_ABOVE.has(point.id) && status !== "completed"))
    // A closed rental's deposit goes back to the customer: its own words stay.
    .map((point) =>
      status === "confirmed" ? ownWords(point, format, figures.deposit.amount) : point,
    );
  const rental: CounterPoint[] =
    beforeReturn && figures.rentalDue > 0 && !figures.hasOnlinePaymentPending
      ? [
          {
            id: "rental",
            icon: "money",
            label: format.t("phone.rental", { amount: format.money(figures.rentalDue) }),
            detail: format.t("phone.due"),
            action: "record-rental",
            actionLabel: format.t("payment.record"),
          },
        ]
      : [];
  if (status === "confirmed") {
    const open = [...points, ...rental];
    const steps = [
      ...open,
      ...doneSteps(settled, figures, format).filter(
        (step) => !open.some((point) => point.id === step.id),
      ),
    ];
    return [
      ...points.filter((point) => LEADING.has(point.id)),
      ...HANDOVER_ORDER.flatMap((id) => steps.filter((point) => point.id === id)),
      ...points.filter((point) => !LEADING.has(point.id) && !HANDOVER_ORDER.includes(point.id)),
    ];
  }
  // Coming back, the machine is looked at before the money.
  const openInspection = status === "ongoing" ? points.filter((p) => p.id === "inspection") : [];
  const others = points.filter((point) => !openInspection.includes(point));
  // Finished, it keeps its row, like the steps before the pickup.
  const keepsReturn =
    settled.returnInspection !== null &&
    (status === "ongoing" || status === "completed") &&
    !points.some((point) => point.id === "inspection");
  const inspection = keepsReturn
    ? [
        doneStep(
          format,
          {
            id: "inspection",
            icon: "inspection",
            label: format.t("counter.point.returnInspection"),
            action: "start-return-inspection",
          },
          format.t("phone.inspectionDone"),
          settled.returnInspection,
        ),
      ]
    : openInspection;
  return [
    ...points.filter((point) => LEADING.has(point.id)),
    ...inspection,
    ...rental,
    ...others.filter((point) => point.id === "deposit"),
    ...others.filter((point) => !LEADING.has(point.id) && point.id !== "deposit"),
  ];
};

export interface PhoneTotal {
  amount: number;
  /** Nothing goes through the store's online payment: it is paid over the counter. */
  label: "phone.paysAtPickup" | "phone.stillOpen";
}

/** What the customer still brings, rental and deposit together; null once nothing is left. */
export const phoneTotal = (
  figures: CounterMoney,
  { paidOnline, delivers }: { paidOnline: boolean; delivers: boolean },
): PhoneTotal | null => {
  const { deposit } = figures;
  const depositDue = deposit.hasLiveHold ? 0 : Math.max(0, deposit.amount - deposit.collected);
  const amount = figures.rentalDue + depositDue;
  if (amount <= 0) return null;
  return { amount, label: paidOnline || delivers ? "phone.stillOpen" : "phone.paysAtPickup" };
};
