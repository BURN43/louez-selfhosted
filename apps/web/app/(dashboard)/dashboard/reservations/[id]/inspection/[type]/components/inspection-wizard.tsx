"use client";

import { useCallback, useMemo, useRef, useState } from "react";

import { useRouter } from "next/navigation";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Camera, FileCheck } from "lucide-react";
import { useNow, useTranslations } from "next-intl";

import type { RepairDowntimeSuggestion } from "@louez/api/contracts/inspections";
import type { InspectionPoint } from "@louez/api/services/inspection-checklists";
import type { AssetType, ConditionRating, InspectionType } from "@louez/types";
import { Badge, Button, Textarea, toastManager } from "@louez/ui";
import { Tooltip, TooltipContent, TooltipTrigger } from "@louez/ui";
import { Kbd } from "@louez/ui/components/kbd";
import { useCopyToClipboard } from "@louez/ui/hooks/use-copy-to-clipboard";
import {
  cn,
  extraKilometres,
  formatCurrency,
  meterUnitNamed,
  type MileageLine,
  type MileageReading,
} from "@louez/utils";

import type { ShownDefect } from "@/components/dashboard/defects/defect-list";
import { PhoneActionBar } from "@/components/dashboard/phone/phone-action-bar";
import { PhonePageHeader } from "@/components/dashboard/phone/phone-page-header";
import {
  PHONE_BUTTON_SHAPE,
  PHONE_MAIN_BUTTON,
  STORE_ACCENT_TONE,
} from "@/components/dashboard/phone/util.phone-tones";
import { SigningLinkDialog } from "@/components/dashboard/signing-link-dialog";
import { SignaturePad } from "@/components/signature/signature-pad";
import { invalidateReservationDetail } from "@/lib/orpc/invalidation";
import { inspectionsMutations } from "@/lib/queries/inspections.queries";
import { ProductImage } from "@/components/product/product-image";
import { useBackTo } from "@/hooks/use-back-to";
import { useFormatLocale } from "@/hooks/use-format-locale";
import { useStore } from "@/contexts/store-context";
import { useHideMobileTabBar } from "@/hooks/use-mobile-tab-bar-hidden";
import { formatReading } from "@/lib/utils/util.reading";
import { useLeaveGuard } from "@/hooks/use-leave-guard";

import { ReadingSection } from "../../../reservation-reading-sections";
import { useCounterFormat } from "../../../use-counter-format";
import { formatAmountInput } from "../../../util.payment-amount-input";
import { damageRowsOf, startedDaysLate } from "../util.return-deductions";
import { type DepartureState, DepartureStateStrip } from "./departure-state";
import { QuickConditionSelector, quickToFullCondition } from "./condition-selector";
import { type DepositDeduction, InspectionDeposit, keptDeductions } from "./inspection-deposit";
import {
  InspectionPoints,
  type PointValue,
  isPointFilled,
  toFieldValue,
} from "./inspection-points";
import { type CapturedPhoto, PhotoCapture } from "./photo-capture";
import { RepairDowntimeSuggestionDialog } from "./repair-downtime-suggestion-dialog";
import { reservationLinesByUnit } from "./util.repair-downtime";
import { ItemDefects, type NewDamage } from "./item-defects";
import { OpenPointsDialog } from "./open-points-dialog";
import { UnsafeHandoverDialog } from "./unsafe-handover-dialog";
import { InspectionView } from "./inspection-view";

interface ReservationItem {
  id: string;
  reservationItemId: string;
  quantity: number;
  productUnitId: string | null;
  unitIdentifier: string | null;
  product: {
    id: string;
    name: string;
    images: string[];
    assetType?: AssetType | null;
  };
  /** On a return, what the departure inspection recorded. */
  departure?: DepartureState;
  /** What the store checks on it beside its state. */
  points?: InspectionPoint[];
  /** What is wrong with it already: at a return, as it left. Absent where it cannot be noted. */
  defects?: ShownDefect[];
  /** What its meter last showed, on a pickup. */
  lastReading?: string | null;
  /** Kilometres past the ones included are charged: without its meter read, they cannot be. */
  chargesKilometres?: boolean;
}

interface InspectionWizardProps {
  reservationId: string;
  reservationNumber: string;
  customerName: string;
  type: InspectionType;
  items: ReservationItem[];
  requireSignature: boolean;
  maxPhotosPerItem: number;
  /** On a return, the deposit to settle; null without one. */
  deposit?: { deposit: string; isCollected: boolean } | null;
  /** What the rental contract charges for the cleaning; null when it names none. */
  cleaningFee?: string | null;
  /** What it charges for each day begun of a late return; null when it does not say. */
  lateFee?: string | null;
  /** Its booked kilometres are charged past what is included. */
  mileage?: { lines: MileageLine[]; days: number } | null;
  /** A German store charges damage apart from services: each amount says which it is. */
  asksKind?: boolean;
  /** When the pickup or the return is planned. */
  dueAt?: Date;
  onComplete?: () => void;
  /** Local preview: no uploads, persistence, cleanup requests or navigation. */
  readOnly?: boolean;
  initialInspections?: Record<string, Pick<ItemInspection, "condition" | "notes" | "photos">>;
}

const isKilometrePoint = ({ fieldType, numberUnit }: InspectionPoint) =>
  fieldType === "number" && meterUnitNamed(numberUnit) === "km";

/** The camera as a button of its own on a phone, as tall as the states beside it. */
const PHONE_BUTTON_ON_PHONE =
  "max-md:corner-s max-md:in-[.theme-lagon]:corner-s max-md:shadow-[inset_0_0_0_1px_var(--foreground)] max-md:in-[.theme-lagon]:h-16 max-md:in-[.theme-lagon]:w-auto";

type QuickCondition = "ok" | "wear" | "damage";

interface ItemInspection {
  reservationItemId: string;
  productUnitId: string | null;
  condition: QuickCondition;
  isClean: boolean;
  points: Record<string, PointValue>;
  notes: string;
  photos: CapturedPhoto[];
  defects: ShownDefect[];
  /** The checklist's points noted as one of them. */
  defectPoints: string[];
  /** What this return found. */
  damages: NewDamage[];
}

const untouched = (item: ReservationItem): ItemInspection => ({
  reservationItemId: item.reservationItemId,
  productUnitId: item.productUnitId,
  condition: "ok",
  isClean: true,
  points: {},
  notes: "",
  photos: [],
  defects: item.defects ?? [],
  defectPoints: [],
  damages: [],
});

// ============================================================================
// One item's row
// ============================================================================

interface ItemRowProps {
  index: number;
  isReturn: boolean;
  item: ReservationItem;
  inspection: ItemInspection;
  maxPhotos: number;
  readOnly: boolean;
  /** Shows the required points still open. */
  showMissing: boolean;
  onChange: (data: Partial<ItemInspection>) => void;
}

/**
 * The item, its state on the right (OK until said otherwise), and the camera
 * beside it. Photos and the note open under the item: by themselves when it is
 * worn or damaged, on the camera otherwise.
 */
function ItemRow({
  index,
  isReturn,
  item,
  inspection,
  maxPhotos,
  readOnly,
  showMissing,
  onChange,
}: ItemRowProps) {
  const t = useTranslations("dashboard.settings.inspection");
  const [defectDraft, setDefectDraft] = useState<string | null>(null);
  // The point the defect being written was noted from.
  const [defectPoint, setDefectPoint] = useState<string | null>(null);
  const [opened, setOpened] = useState(false);
  // The camera's click while the row is closed: the picker opens once it shows.
  const [pickOnOpen, setPickOnOpen] = useState(false);
  const pickerRef = useRef<(() => void) | null>(null);
  const tReservations = useTranslations("dashboard.reservations");
  const hasIssue = inspection.condition !== "ok";
  const expanded =
    opened || hasIssue || inspection.photos.length > 0 || inspection.notes.trim() !== "";
  // The camera takes a photo: the row opens if it was closed, and the picker opens
  // either way (it no longer only folds the row).
  const takePhoto = () => {
    if (expanded && pickerRef.current) {
      pickerRef.current();
      return;
    }
    setOpened(true);
    setPickOnOpen(true);
  };

  return (
    <li
      data-demo-target={`inspection-row-${index}`}
      className="py-l edge-t-s first:edge-t-none first:pt-zero max-md:-mx-(--dashboard-gutter) max-md:px-(--dashboard-gutter) max-md:py-xl"
    >
      <div className="flex flex-wrap items-center gap-x-l gap-y-m">
        <div className="flex min-w-[min(100%,14rem)] flex-1 items-center gap-l">
          <ProductImage
            src={item.product.images[0]}
            alt=""
            sizes="54px"
            containerClassName={cn("h-10 shrink-0 rounded-md", !readOnly && "max-md:h-14")}
          />
          <div className="min-w-0 flex-1">
            <p
              className={cn(
                "truncate text-body-m font-medium",
                !readOnly && "max-md:text-body-l max-md:font-semibold max-md:whitespace-normal",
              )}
            >
              {item.product.name}
            </p>
            <p
              className={cn("text-muted-foreground text-body-s", !readOnly && "max-md:text-body-m")}
            >
              {item.unitIdentifier ? (
                <span className="font-data">{item.unitIdentifier}</span>
              ) : (
                tReservations("phone.pieces", { count: item.quantity })
              )}
            </p>
          </div>
        </div>
        <div
          className={cn(
            "flex shrink-0 items-center gap-s",
            !readOnly && "max-md:w-full max-md:flex-row-reverse max-md:gap-l",
          )}
        >
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size={inspection.photos.length > 0 ? "sm" : "icon-sm"}
                  aria-label={t("wizard.addPhoto")}
                  aria-expanded={expanded}
                  disabled={!readOnly && inspection.photos.length >= maxPhotos}
                  onClick={takePhoto}
                  className={cn(
                    !readOnly && [
                      PHONE_BUTTON_ON_PHONE,
                      "max-md:h-16 max-md:w-auto max-md:min-w-0 max-md:flex-1 max-md:flex-col max-md:gap-xs max-md:px-xxs max-md:text-body-m max-md:font-semibold",
                    ],
                  )}
                />
              }
            >
              <Camera data-slot="icon" className={cn(!readOnly && "max-md:size-5")} />
              {inspection.photos.length > 0 ? (
                <span className={cn(!readOnly && "max-md:hidden")}>{inspection.photos.length}</span>
              ) : null}
              {readOnly ? null : (
                <span className="md:hidden">
                  {inspection.photos.length > 0
                    ? t("wizard.photoCount", { count: inspection.photos.length })
                    : t("wizard.photo")}
                </span>
              )}
            </TooltipTrigger>
            <TooltipContent>{t("wizard.addPhoto")}</TooltipContent>
          </Tooltip>
          <QuickConditionSelector
            value={inspection.condition}
            onChange={(condition) => {
              // A damage at the return is a new one, said in words: the state follows from it.
              if (!isReturn || !item.defects) onChange({ condition });
              else if (condition === "damage")
                setDefectDraft(inspection.damages.length ? null : "");
              else if (inspection.damages.length === 0) onChange({ condition });
            }}
            wideOnPhone={!readOnly}
          />
        </div>
      </div>

      {item.departure ? <DepartureStateStrip state={item.departure} /> : null}

      {expanded ? (
        <div className="mt-l space-y-m sm:ps-[calc(2.5rem*4/3+var(--space-l))]">
          <PhotoCapture
            compact
            pickerRef={pickerRef}
            openOnMount={pickOnOpen}
            photos={inspection.photos}
            onPhotosChange={(photos) => onChange({ photos })}
            maxPhotos={maxPhotos}
            readOnly={readOnly}
          />
          <Textarea
            data-demo-target={index === 0 ? "inspection-item-notes" : undefined}
            aria-label={t("wizard.notes")}
            value={inspection.notes}
            onChange={(event) => onChange({ notes: event.target.value })}
            placeholder={t("wizard.notesPlaceholder")}
            rows={2}
            className="max-md:corner-s!"
          />
        </div>
      ) : null}
      {readOnly ? null : (
        <InspectionPoints
          needsUnits={Boolean(item.chargesKilometres) && item.quantity > 1}
          isVehicle={item.product.assetType === "vehicle"}
          points={item.points ?? []}
          values={inspection.points}
          departure={item.departure?.points}
          lastReading={item.lastReading}
          isClean={inspection.isClean}
          showMissing={showMissing}
          onChange={(pointId, value) =>
            onChange({ points: { ...inspection.points, [pointId]: value } })
          }
          onCleanChange={(isClean) => onChange({ isClean })}
          onDefect={
            item.defects && !isReturn
              ? ({ id, name }) => {
                  setDefectPoint(id);
                  setDefectDraft(t("defects.pointNotOk", { name }));
                }
              : undefined
          }
          defectPoints={inspection.defectPoints}
          itemName={[item.product.name, item.unitIdentifier].filter(Boolean).join(" · ")}
          onAllInOrder={(pointIds) =>
            onChange({
              points: {
                ...inspection.points,
                ...Object.fromEntries(pointIds.map((pointId) => [pointId, true])),
              },
            })
          }
        />
      )}
      {item.defects && !readOnly ? (
        <ItemDefects
          item={{ productId: item.product.id, productUnitId: item.productUnitId }}
          isReturn={isReturn}
          defects={inspection.defects}
          damages={inspection.damages}
          draft={defectDraft}
          onDraft={(draft) => {
            setDefectDraft(draft);
            setDefectPoint(null);
          }}
          onDefects={(defects) =>
            onChange({
              defects,
              ...(defectPoint && defects.length > inspection.defects.length
                ? { defectPoints: [...inspection.defectPoints, defectPoint] }
                : {}),
            })
          }
          onDamages={(damages) =>
            onChange({ damages, condition: damages.length > 0 ? "damage" : "ok" })
          }
        />
      ) : null}
    </li>
  );
}

// ============================================================================
// The inspection
// ============================================================================

/**
 * The whole inspection on one page: every item with its state, photos and
 * note, then the general notes. Nothing hides behind a step, and anything can
 * still be changed until it is completed. When the store asks for the
 * customer's signature, the finished report is then handed to them through a
 * signing link.
 */
export function InspectionWizard({
  reservationId,
  reservationNumber,
  customerName,
  type,
  items,
  requireSignature,
  maxPhotosPerItem,
  deposit = null,
  cleaningFee = null,
  lateFee = null,
  mileage = null,
  asksKind = false,
  dueAt,
  onComplete,
  readOnly = false,
  initialInspections,
}: InspectionWizardProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { mutateAsync: createInspection } = useMutation(inspectionsMutations.create());
  const { mutateAsync: completeInspection } = useMutation(inspectionsMutations.complete());
  const t = useTranslations("dashboard.settings.inspection");
  const tReservations = useTranslations("dashboard.reservations");
  const tExtraKm = useTranslations("dashboard.reservations.extraKm");
  const { intl } = useFormatLocale();
  const now = useNow();
  const { timezone, currency } = useStore();

  const [inspections, setInspections] = useState<Map<string, ItemInspection>>(() => {
    const map = new Map<string, ItemInspection>();
    items.forEach((item) => {
      map.set(item.id, { ...untouched(item), ...initialInspections?.[item.id] });
    });
    return map;
  });
  const [globalNotes, setGlobalNotes] = useState("");
  // What the team changed on the suggested deductions, and the ones it added.
  const [deductionEdits, setDeductionEdits] = useState<Record<string, Partial<DepositDeduction>>>(
    {},
  );
  const [ownDeductions, setOwnDeductions] = useState<string[]>([]);
  const [staffSignature, setStaffSignature] = useState<string | null>(null);
  // Asked before it is finished: something marked as not to be used goes out, or points are open.
  const [asks, setAsks] = useState<"unsafe" | "open" | null>(null);
  // Set by a first try with something missing: what is missing then shows.
  const [showMissing, setShowMissing] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  // The finished report handed to the customer to sign, then what follows it.
  const [signing, setSigning] = useState<{
    open: boolean;
    suggestion: RepairDowntimeSuggestion | null;
  }>({ open: false, suggestion: null });
  const [completedAt, setCompletedAt] = useState<Date | null>(null);
  // Saved on the server: nothing is at stake any more (the repair dialog's links leave freely).
  const [saved, setSaved] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [repairDowntimeSuggestion, setRepairDowntimeSuggestion] =
    useState<RepairDowntimeSuggestion | null>(null);

  const { copy: copyNumber } = useCopyToClipboard({
    onCopy: () => toastManager.add({ title: tReservations("numberCopied"), type: "success" }),
    onError: () => toastManager.add({ title: tReservations("numberCopyError"), type: "error" }),
  });

  // A photo taken, a state other than OK or a note: leaving the inspection
  // before it is saved asks first. Saved, nothing is at stake.
  const hasEnteredSomething =
    !readOnly &&
    completedAt === null &&
    !saved &&
    (globalNotes.trim() !== "" ||
      Array.from(inspections.values()).some(
        (inspection) =>
          inspection.photos.length > 0 ||
          inspection.condition !== "ok" ||
          !inspection.isClean ||
          inspection.damages.length > 0 ||
          Object.values(inspection.points).some(Boolean) ||
          inspection.notes.trim() !== "",
      ));
  const { guard, dialog: leaveGuardDialog } = useLeaveGuard(hasEnteredSomething);
  // Photos not saved yet are never deleted on unmount: with Cache Components,
  // leaving the page hides it in an <Activity> boundary, which runs effect
  // cleanups but keeps this state, so the inspection would later save keys of
  // deleted files (Gleap #847). An abandoned inspection leaves orphans.

  const tally = useMemo(() => {
    const counts = { ok: 0, wear: 0, damage: 0 };
    inspections.forEach((inspection) => {
      counts[inspection.condition]++;
    });
    return counts;
  }, [inspections]);

  // The summary before completing: the items found worn or damaged, and the photos taken.
  const issues = items.flatMap((item) => {
    const inspection = inspections.get(item.id);
    return inspection && inspection.condition !== "ok" ? [{ item, inspection }] : [];
  });
  const photoTotal = Array.from(inspections.values()).reduce(
    (sum, inspection) => sum + inspection.photos.length,
    0,
  );

  const handleInspectionChange = useCallback(
    (itemId: string, data: Partial<ItemInspection>) => {
      setInspections((prev) => {
        const updated = new Map(prev);
        const item = items.find((candidate) => candidate.id === itemId);
        const current = updated.get(itemId) ?? (item && untouched(item));
        if (current) updated.set(itemId, { ...current, ...data });
        return updated;
      });
    },
    [items],
  );

  const suggestedAmount = (amount: number) => formatAmountInput(amount, intl, 2);
  const readings = items.map((item): MileageReading => {
    const point = item.points?.find(isKilometrePoint);
    const end =
      point && toFieldValue(point, inspections.get(item.id)?.points[point.id]).numberValue;
    const start = item.departure?.kilometres;
    return {
      key: item.id,
      lineId: item.reservationItemId,
      quantity: item.quantity,
      start: start ? Number(start) : null,
      end: end ?? null,
    };
  });
  const extraKm = mileage ? extraKilometres({ ...mileage, readings }) : [];
  const nameOf = (item: ReservationItem) =>
    [item.product.name, item.unitIdentifier].filter(Boolean).join(" · ");
  /** Said where the amount would stand: these kilometres were not counted. */
  const uncounted = mileage
    ? items.filter((item, index) => {
        const reading = readings[index];
        return (
          item.chargesKilometres &&
          (item.quantity > 1 || !reading || reading.start === null || reading.end === null)
        );
      })
    : [];
  const daysLate = type === "return" && dueAt ? startedDaysLate(dueAt, now) : 0;
  /** What the findings suggest keeping, as the team changed it, then what it added. */
  const deductions: DepositDeduction[] = deposit
    ? [
        ...(Array.from(inspections.values()).some(({ isClean }) => !isClean)
          ? [
              {
                key: "cleaning",
                label: t("deposit.cleaning"),
                hint: cleaningFee ? t("deposit.fromContract") : undefined,
                amount: cleaningFee ? suggestedAmount(Number(cleaningFee)) : "",
                isKept: cleaningFee !== null,
                isOwn: false,
                kind: "service" as const,
              },
            ]
          : []),
        // Never kept by itself: the two may have agreed on a later return.
        ...(daysLate > 0
          ? [
              {
                key: "late",
                label: t("deposit.late"),
                hint: t("deposit.lateDays", { count: daysLate }),
                amount: lateFee ? suggestedAmount(Number(lateFee) * daysLate) : "",
                isKept: false,
                isOwn: false,
                kind: "service" as const,
              },
            ]
          : []),
        ...extraKm.flatMap((row) => {
          const item = items.find(({ id }) => id === row.key);
          if (!item) return [];
          const label = tExtraKm("lineName", {
            extra: formatReading(row.extraKm, null, intl),
            price: formatCurrency(row.price, currency, intl),
          });
          const key = `km:${row.key}`;
          const amount = suggestedAmount(row.amount);
          const typed = deductionEdits[key]?.amount;
          return [
            {
              key,
              label: items.length > 1 ? `${nameOf(item)}: ${label}` : label,
              hint: tExtraKm("lineDescription", {
                start: formatReading(row.start, null, intl),
                end: formatReading(row.end, null, intl),
                km: formatReading(row.includedKm, null, intl),
              }),
              amount,
              isKept: true,
              isOwn: false,
              kind: "service" as const,
              // An amount the team typed is its own decision, not the count.
              ...(typed === undefined || typed === amount
                ? {
                    mileageOf: {
                      reservationItemId: item.reservationItemId,
                      productUnitId: item.productUnitId,
                    },
                  }
                : {}),
            },
          ];
        }),
        ...damageRowsOf(
          items.map((item) => ({
            id: item.id,
            name: item.product.name,
            damages: inspections.get(item.id)?.damages ?? [],
          })),
        ).map((row) => ({
          ...row,
          hint: t("deposit.estimate"),
          amount: "",
          isKept: false,
          isOwn: false,
          kind: "damage" as const,
        })),
        ...ownDeductions.map((key) => ({
          key,
          label: "",
          amount: "",
          isKept: true,
          isOwn: true,
          kind: "service" as const,
        })),
      ].map((deduction) => ({ ...deduction, ...deductionEdits[deduction.key] }))
    : [];

  const openPoints = items.flatMap((item) => {
    const open = (item.points ?? []).filter(
      (point) => !isPointFilled(point, inspections.get(item.id)?.points[point.id]),
    );
    const isTickable = ({ fieldType }: InspectionPoint) => fieldType === "checkbox";
    const warning = !item.chargesKilometres
      ? null
      : item.quantity > 1
        ? t("points.assignUnits")
        : open.some(isKilometrePoint)
          ? t("points.open.noKilometres")
          : null;
    return open.length > 0 || warning
      ? [
          {
            id: item.id,
            name: [item.product.name, item.unitIdentifier].filter(Boolean).join(" · "),
            unticked: open.filter(isTickable).map(({ name }) => name),
            empty: open.filter((point) => !isTickable(point)).map(({ name }) => name),
            warning,
            required: open.filter(({ isRequired }) => isRequired).length,
          },
        ]
      : [];
  });
  const missingPoints = openPoints.reduce((sum, { required }) => sum + required, 0);
  const needsSignature = requireSignature && !readOnly && staffSignature === null;

  // The back arrow returns through the history when the reservation is where
  // the user came from: restored from the client cache, not rendered again.
  const goBack = useBackTo(`/dashboard/reservations/${reservationId}`);
  const backToReservation = useCallback(() => {
    router.push(`/dashboard/reservations/${reservationId}`);
  }, [reservationId, router]);

  const finishInspectionFlow = useCallback(() => {
    setRepairDowntimeSuggestion(null);
    onComplete?.();
    if (!readOnly) backToReservation();
  }, [onComplete, backToReservation, readOnly]);

  // After the report: the units to take out of service, if any, then the reservation.
  const continueAfterReport = useCallback(
    (suggestion: RepairDowntimeSuggestion | null) => {
      if (suggestion) setRepairDowntimeSuggestion(suggestion);
      else finishInspectionFlow();
    },
    [finishInspectionFlow],
  );

  const unsafeItems = items.flatMap((item) => {
    const unsafe = (inspections.get(item.id)?.defects ?? []).filter(({ isUnsafe }) => isUnsafe);
    return type === "departure" && unsafe.length > 0
      ? [
          {
            reservationItemId: item.reservationItemId,
            productUnitId: item.productUnitId,
            name: [item.product.name, item.unitIdentifier].filter(Boolean).join(" · "),
            defects: unsafe.map(({ description }) => description).join("; "),
          },
        ]
      : [];
  });

  // At the handover, the defects it goes out with; a return counts what is new as damage.
  const defects =
    type === "departure" ? Array.from(inspections.values()).flatMap((item) => item.defects) : [];
  const open = readOnly
    ? 0
    : openPoints.reduce((sum, { unticked, empty }) => sum + unticked.length + empty.length, 0);
  const counts = {
    ok: open + defects.length === 0 ? tally.ok : 0,
    open,
    defects: defects.length,
    unsafe: defects.filter(({ isUnsafe }) => isUnsafe).length,
    wear: tally.wear,
    damage: tally.damage,
  };
  /** Where the report stands: an item is only "OK" while no point and no defect is open. */
  const status = (["ok", "open", "defects", "unsafe", "wear", "damage"] as const)
    .filter((kind) => counts[kind] > 0)
    .map((kind) => t(`wizard.tally.${kind}`, { count: counts[kind] }))
    .join(", ");

  const submit = async (accepted: "unsafe" | "open" | null) => {
    if (readOnly) {
      setCompletedAt(new Date());
      onComplete?.();
      return;
    }
    setAsks(null);
    if (missingPoints > 0 || needsSignature) {
      setShowMissing(true);
      toastManager.add({
        title:
          missingPoints > 0
            ? t("points.missing", { count: missingPoints })
            : t("signature.staffMissing"),
        type: "error",
      });
      if (missingPoints === 0) {
        endRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
      }
      return;
    }
    if (unsafeItems.length > 0 && accepted === null) {
      setAsks("unsafe");
      return;
    }
    if (openPoints.length > 0 && accepted !== "open") {
      setAsks("open");
      return;
    }
    setIsSubmitting(true);

    try {
      const itemsData = Array.from(inspections, ([id, inspection]) => ({
        reservationItemId: inspection.reservationItemId,
        productUnitId: inspection.productUnitId,
        overallCondition: quickToFullCondition(inspection.condition) as ConditionRating,
        isClean: inspection.isClean,
        notes: inspection.notes || null,
        fieldValues: (items.find((item) => item.id === id)?.points ?? []).map((point) =>
          toFieldValue(point, inspection.points[point.id]),
        ),
        photos: inspection.photos.map((photo) => ({
          key: photo.key,
          caption: photo.caption || null,
        })),
        newDamages: inspection.damages.map(({ description, isUnsafe, photo }) => ({
          description,
          isUnsafe,
          photoKey: photo?.key ?? null,
        })),
      }));

      const hasDamage = Array.from(inspections.values()).some((i) => i.condition === "damage");

      const { inspectionId } = await createInspection({
        reservationId,
        type,
        notes: globalNotes || null,
        items: itemsData,
        depositDeductions: keptDeductions(deductions),
      });

      const { repairDowntimeSuggestion: suggestion } = await completeInspection({
        inspectionId,
        notes: globalNotes || null,
        hasDamage,
        damageDescription: hasDamage
          ? Array.from(inspections.values())
              .filter((i) => i.condition === "damage")
              .flatMap((i) => [...i.damages.map(({ description }) => description), i.notes])
              .filter(Boolean)
              .join("; ") || null
          : null,
        estimatedDamageCost: null,
        staffSignature,
      });

      setSaved(true);
      toastManager.add({
        title: t("wizard.inspectionComplete"),
        type: "success",
      });
      await invalidateReservationDetail(queryClient, reservationId);

      if (requireSignature) {
        setSigning({ open: true, suggestion: suggestion ?? null });
        return;
      }
      continueAfterReport(suggestion ?? null);
    } catch (error) {
      console.error("Inspection error:", error);
      toastManager.add({ title: t("wizard.inspectionError"), type: "error" });
      // With the draft there, the page offers to finish it. Refused, it reads the booking again:
      // an extension since then changes the kilometres included.
      router.refresh();
    } finally {
      setIsSubmitting(false);
    }
  };
  const handleSubmit = () => void submit(null);

  // On a phone the page's own bar takes the tab bar's place.
  useHideMobileTabBar(!readOnly);
  const counterFormat = useCounterFormat({ now, timezone, currency });

  const reservationLinesOfUnit = useMemo(() => reservationLinesByUnit(items), [items]);

  if (completedAt) {
    return (
      <InspectionView
        readOnly
        reservationId={reservationId}
        reservationNumber={reservationNumber}
        customerName={customerName}
        requireSignature={requireSignature}
        inspection={{
          id: `preview-${reservationId}-${type}`,
          type,
          status: "completed",
          hasDamage: tally.damage > 0,
          notes: globalNotes || null,
          performedByName: null,
          createdAt: completedAt,
          signedAt: null,
          customerSignature: null,
          items: items.map((item) => {
            const inspection = inspections.get(item.id);
            return {
              id: item.id,
              productName: item.product.name,
              condition: quickToFullCondition(inspection?.condition ?? "ok"),
              notes: inspection?.notes || null,
              photos: (inspection?.photos ?? []).map((photo) => ({
                id: photo.id,
                url: photo.url,
                thumbnailUrl: photo.thumbnailUrl ?? null,
                caption: photo.caption ?? null,
              })),
            };
          }),
        }}
      />
    );
  }

  const completeButton = (demoTarget?: string) => (
    <Button data-demo-target={demoTarget} onClick={handleSubmit} isPending={isSubmitting}>
      <FileCheck data-slot="icon" />
      {t("wizard.complete")}
    </Button>
  );

  return (
    <div className="@container/detail mx-auto w-full max-w-3xl">
      {/* Header: the reservation page's own. */}
      {readOnly ? null : (
        <PhonePageHeader
          back={
            <Button
              variant="ghost"
              size="icon"
              touch
              aria-label={t("wizard.back")}
              className="-ms-m shrink-0"
              onClick={() => guard(goBack)}
            >
              <ArrowLeft />
            </Button>
          }
          title={t(`wizard.phoneTitle.${type}`)}
          subtitle={
            dueAt
              ? tReservations("phone.subtitle", {
                  status: customerName,
                  detail: tReservations(
                    type === "departure" ? "phone.pickupAt" : "phone.returnAt",
                    {
                      day: counterFormat.day(dueAt),
                      time: counterFormat.time(dueAt),
                    },
                  ),
                })
              : customerName
          }
        />
      )}
      <header className={cn("flex items-center gap-m", !readOnly && "max-md:hidden")}>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                aria-label={t("wizard.back")}
                className="-ms-m shrink-0"
                disabled={readOnly}
                onClick={() => guard(goBack)}
              />
            }
          >
            <ArrowLeft />
          </TooltipTrigger>
          <TooltipContent>{t("wizard.back")}</TooltipContent>
        </Tooltip>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-l gap-y-xs">
          <h1 className="min-w-0 font-display text-body-xl font-medium wrap-anywhere @min-[40rem]/detail:text-display-xs">
            {t(`wizard.${type}Inspection`)}
          </h1>
          <Tooltip>
            <TooltipTrigger
              render={
                <button
                  type="button"
                  className="shrink-0 cursor-copy corner-s outline-none focus-visible:ring-1 focus-visible:ring-ring/50 [&:hover>kbd]:bg-accent"
                  onClick={() => void copyNumber(reservationNumber)}
                />
              }
            >
              <Kbd className="h-6 px-s font-data text-body-s tabular-nums transition-colors">
                #{reservationNumber}
              </Kbd>
            </TooltipTrigger>
            <TooltipContent>{tReservations("copyNumber")}</TooltipContent>
          </Tooltip>
          <span className="text-muted-foreground min-w-0 truncate text-body-m">{customerName}</span>
        </div>
        <div className="hidden shrink-0 @min-[40rem]/detail:block">{completeButton()}</div>
      </header>

      <div className="mt-xl flex flex-col gap-xxl">
        <ReadingSection
          title={t("wizard.items")}
          // The phone's title says it already.
          className={cn(!readOnly && "max-md:[&>:has(h2)]:hidden max-md:[&>h2]:hidden")}
        >
          <p className="text-muted-foreground -mt-s mb-m text-body-s">
            {items.some(({ points }) => points?.some(({ fieldType }) => fieldType === "checkbox"))
              ? t("wizard.tickHint")
              : t("wizard.defaultOkHint")}
          </p>
          <ul>
            {items.map((item, index) => (
              <ItemRow
                isReturn={type === "return"}
                key={item.id}
                index={index}
                item={item}
                inspection={inspections.get(item.id) ?? untouched(item)}
                maxPhotos={maxPhotosPerItem}
                readOnly={readOnly}
                showMissing={showMissing}
                onChange={(data) => handleInspectionChange(item.id, data)}
              />
            ))}
          </ul>
        </ReadingSection>

        <ReadingSection title={t("wizard.globalNotes")}>
          <Textarea
            aria-label={t("wizard.globalNotes")}
            value={globalNotes}
            onChange={(event) => setGlobalNotes(event.target.value)}
            placeholder={t("wizard.globalNotesPlaceholder")}
            rows={3}
            className="max-md:corner-s!"
          />
        </ReadingSection>

        {deposit && !readOnly ? (
          <InspectionDeposit
            deposit={deposit}
            customerName={customerName}
            currency={currency}
            deductions={deductions}
            notes={uncounted.map((item) => t("deposit.noKilometres", { name: nameOf(item) }))}
            asksKind={asksKind}
            onChange={(key, patch) =>
              setDeductionEdits((edits) => ({ ...edits, [key]: { ...edits[key], ...patch } }))
            }
            onAdd={() => setOwnDeductions((keys) => [...keys, `own-${keys.length}`])}
          />
        ) : null}

        {requireSignature && !readOnly ? (
          <div ref={endRef}>
            <ReadingSection title={t("signature.staffTitle")}>
              <p className="-mt-s mb-m text-body-s text-muted-foreground">
                {t("signature.staffHint")}
              </p>
              <SignaturePad
                onChange={setStaffSignature}
                placeholder={t("signature.staffPlaceholder")}
                clearLabel={t("signature.clear")}
                disabled={isSubmitting}
              />
              {showMissing && needsSignature ? (
                <p role="alert" className="mt-s text-body-s text-destructive">
                  {t("signature.staffMissing")}
                </p>
              ) : null}
            </ReadingSection>
          </div>
        ) : null}

        {/* Before signing: what was found, item by item (prod's summary step). */}
        <div className={cn(!readOnly && "max-md:hidden")}>
          <ReadingSection title={t("wizard.summary")}>
            <div data-demo-target="inspection-summary" className="space-y-l">
              <p className="flex flex-wrap items-center gap-x-m gap-y-xs text-body-m">
                <span className={cn("font-medium", tally.damage > 0 && "text-destructive")}>
                  {tally.damage > 0 ? t("wizard.damageDetected") : t("wizard.allGood")}
                </span>
                <span className="text-muted-foreground">
                  {t("wizard.summaryItems", { count: items.length })}
                  {photoTotal > 0 ? ` · ${t("wizard.photos")} : ${photoTotal}` : ""}
                </span>
              </p>
              {issues.length > 0 ? (
                <div className="space-y-s">
                  <h3 className="text-body-s text-muted-foreground">
                    {t("wizard.itemsWithIssues")}
                  </h3>
                  <ul className="space-y-xs">
                    {issues.map(({ item, inspection }) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-l text-body-m"
                      >
                        <span className="min-w-0 truncate">
                          {item.product.name}
                          {item.unitIdentifier ? (
                            <span className="text-muted-foreground font-data">
                              {" "}
                              {item.unitIdentifier}
                            </span>
                          ) : null}
                        </span>
                        <span className="flex shrink-0 items-center gap-m">
                          {inspection.photos.length > 0 ? (
                            <span
                              className="text-muted-foreground inline-flex items-center gap-xs text-body-s tabular-nums"
                              aria-label={`${t("wizard.photos")} : ${inspection.photos.length}`}
                            >
                              <Camera aria-hidden className="size-3.5" />
                              {inspection.photos.length}
                            </span>
                          ) : null}
                          <Badge
                            size="sm"
                            variant={inspection.condition === "damage" ? "failed" : "expired"}
                          >
                            {t(`conditions.${inspection.condition}`)}
                          </Badge>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          </ReadingSection>
        </div>

        {/* The end of the page: what was found, and the button that saves it. */}
        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-l edge-t-s border-border pt-xl",
            !readOnly && "max-md:hidden",
          )}
        >
          <p className="text-body-s text-muted-foreground">{status}</p>
          {completeButton("inspection-complete")}
        </div>
      </div>

      {readOnly ? null : (
        <PhoneActionBar note={status}>
          <Button
            className={cn(PHONE_BUTTON_SHAPE, PHONE_MAIN_BUTTON, STORE_ACCENT_TONE, "flex-1")}
            onClick={handleSubmit}
            isPending={isSubmitting}
            data-attr="inspection.phone-complete"
          >
            {t("wizard.complete")}
          </Button>
        </PhoneActionBar>
      )}

      {!readOnly && requireSignature && (
        <SigningLinkDialog
          open={signing.open}
          onOpenChange={(open) => {
            if (open) return;
            setSigning((current) => ({ ...current, open: false }));
            continueAfterReport(signing.suggestion);
          }}
          reservationId={reservationId}
          documentType={type === "departure" ? "departure_inspection" : "return_inspection"}
        />
      )}

      {!readOnly && (
        <RepairDowntimeSuggestionDialog
          open={repairDowntimeSuggestion !== null}
          units={repairDowntimeSuggestion?.units ?? []}
          reservationNumber={reservationNumber}
          reservationLinesOfUnit={reservationLinesOfUnit}
          onDone={finishInspectionFlow}
        />
      )}

      {leaveGuardDialog}
      <UnsafeHandoverDialog
        reservationId={reservationId}
        items={asks === "unsafe" ? unsafeItems : []}
        onHandOver={() => void submit("unsafe")}
        onClose={() => setAsks(null)}
      />
      <OpenPointsDialog
        items={asks === "open" ? openPoints : []}
        onFinish={() => void submit("open")}
        onClose={() => setAsks(null)}
      />
    </div>
  );
}
