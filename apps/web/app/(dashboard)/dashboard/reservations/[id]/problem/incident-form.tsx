"use client";

import { useId, useState } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { useMutation } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { useTranslations } from "next-intl";

import type { IncidentLine, LaterBooking } from "@louez/api/services/reservation-incidents";
import { Button, Input, Switch, Textarea, toastManager } from "@louez/ui";
import { Field, FieldControl, FieldDescription, FieldLabel } from "@louez/ui/components/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@louez/ui/components/input-group";
import { Radio, RadioGroup } from "@louez/ui/components/radio-group";
import { buildStoreDate, cn, formatCurrency, getCurrencySymbol } from "@louez/utils";
import { type CreateIncidentInput, INCIDENT_KINDS, type IncidentKind } from "@louez/validations";

import { PhoneActionBar } from "@/components/dashboard/phone/phone-action-bar";
import { PhonePageHeader } from "@/components/dashboard/phone/phone-page-header";
import {
  PHONE_BUTTON_SHAPE,
  PHONE_MAIN_BUTTON,
  STORE_ACCENT_TONE,
} from "@/components/dashboard/phone/util.phone-tones";
import { ProductImage } from "@/components/product/product-image";
import { useStore } from "@/contexts/store-context";
import { useFormatLocale } from "@/hooks/use-format-locale";
import { useHideMobileTabBar } from "@/hooks/use-mobile-tab-bar-hidden";
import { apiErrorText } from "@/lib/orpc/errors";
import { incidentsMutations } from "@/lib/queries/incidents.queries";
import { formatStoreDate, formatStoreDateRange } from "@/lib/utils/store-date";

import { type CapturedPhoto, PhotoCapture } from "../inspection/[type]/components/photo-capture";
import { ReadingSection } from "../reservation-reading-sections";
import { type IncidentUsability, rentLeft, suggestConsequences } from "./util.incident-suggestion";

interface IncidentFormProps {
  reservationId: string;
  customerName: string;
  startDate: Date;
  endDate: Date;
  lines: Array<IncidentLine & { laterBookings: LaterBooking[] }>;
  /** What the store holds or agreed as a deposit; 0 without one. */
  deposit: number;
}

const USABILITIES = ["usable", "limited", "unusable"] as const;
const RENT_DECISIONS: Record<IncidentKind, CreateIncidentInput["rentDecision"][]> = {
  theft: ["ended", "unchanged", "open"],
  loss: ["ended", "unchanged", "open"],
  defect: ["ended", "reduced", "unchanged", "open"],
  accident: ["ended", "reduced", "unchanged", "open"],
};

const lineKey = (line: IncidentLine) => `${line.reservationItemId}-${line.productUnitId ?? ""}`;

/**
 * A problem with an item, on one page: what happened first, then what there
 * is to say about it and what follows. What follows is suggested, as the
 * terms have it, until the member decides otherwise.
 */
export function IncidentForm({
  reservationId,
  customerName,
  startDate,
  endDate,
  lines,
  deposit,
}: IncidentFormProps) {
  const t = useTranslations("dashboard.reservations.incident");
  const tErrors = useTranslations("errors");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const { timezone = "UTC", currency } = useStore();
  const { intl } = useFormatLocale();
  useHideMobileTabBar(true);
  const save = useMutation(incidentsMutations.create());

  const [kind, setKind] = useState<IncidentKind | null>(null);
  const [selected, setSelected] = useState(
    lines.length === 1 && lines[0] ? lineKey(lines[0]) : null,
  );
  const [day, setDay] = useState(() => formatStoreDate(new Date(), timezone, "yyyy-MM-dd", "en"));
  const [time, setTime] = useState(() => formatStoreDate(new Date(), timezone, "HH:mm", "en"));
  const [facts, setFacts] = useState({
    place: "",
    description: "",
    othersInvolved: "",
    policeStation: "",
    policeReference: "",
  });
  const [isWholeItem, setIsWholeItem] = useState(true);
  const [usability, setUsability] = useState<IncidentUsability>("usable");
  const [photos, setPhotos] = useState<CapturedPhoto[]>([]);
  // What the member decided otherwise than suggested.
  const [decided, setDecided] = useState<
    Partial<ReturnType<typeof suggestConsequences>> & { amount?: string }
  >({});
  const [showMissing, setShowMissing] = useState(false);

  const back = `/dashboard/reservations/${reservationId}`;
  const line = lines.find((candidate) => lineKey(candidate) === selected);
  const occurredAt =
    day && time ? buildStoreDate(new Date(`${day}T00:00:00`), time, timezone) : null;
  const consequences = kind
    ? { ...suggestConsequences(kind, isWholeItem, usability), ...decided }
    : null;
  const suggestedAmount =
    line && occurredAt && consequences?.rentDecision === "ended"
      ? rentLeft(line.rent, startDate, endDate, occurredAt)
      : 0;
  const amount =
    decided.amount ?? (suggestedAmount > 0 ? suggestedAmount.toFixed(2).replace(".", ",") : "");
  const hasAmount =
    consequences?.rentDecision === "ended" || consequences?.rentDecision === "reduced";
  const withPolice = kind === "theft" || kind === "accident";
  const isMissing = {
    item: !line,
    when: !occurredAt,
    description: !facts.description.trim(),
  };

  const pick = (next: IncidentKind) => {
    setKind(next);
    // Another problem has other consequences.
    setDecided({});
  };
  const textField = (name: keyof typeof facts, label: string, hint?: string) => (
    <Field className="grid content-start gap-m">
      <FieldLabel>{label}</FieldLabel>
      <FieldControl
        render={
          <Input
            value={facts[name]}
            maxLength={name === "policeReference" ? 100 : 255}
            autoComplete="off"
            onChange={(event) => setFacts((old) => ({ ...old, [name]: event.target.value }))}
          />
        }
      />
      {hint ? <FieldDescription>{hint}</FieldDescription> : null}
    </Field>
  );

  const submit = async () => {
    if (!kind || !consequences) return;
    if (!line || !occurredAt || isMissing.description) {
      setShowMissing(true);
      toastManager.add({ title: t("missing"), type: "error" });
      return;
    }
    const typedAmount = Number(amount.replace(",", "."));
    try {
      await save.mutateAsync({
        reservationId,
        reservationItemId: line.reservationItemId,
        productUnitId: line.productUnitId,
        kind,
        occurredAt,
        ...facts,
        othersInvolved: kind === "accident" ? facts.othersInvolved : null,
        policeStation: withPolice ? facts.policeStation : null,
        policeReference: withPolice ? facts.policeReference : null,
        isWholeItem: kind === "loss" ? isWholeItem : null,
        usability: kind === "defect" ? usability : null,
        photos: photos.map(({ key }) => ({ key })),
        isBlocked: consequences.isBlocked,
        rentDecision: consequences.rentDecision,
        rentReduction: hasAmount && typedAmount > 0 ? typedAmount.toFixed(2) : null,
        depositDecision: deposit > 0 ? consequences.depositDecision : "unchanged",
      });
    } catch (error) {
      toastManager.add({ title: apiErrorText(error, tErrors), type: "error" });
      return;
    }
    toastManager.add({ title: t("saved"), type: "success" });
    router.push(back);
    router.refresh();
  };

  return (
    <div className="@container/detail mx-auto w-full max-w-3xl">
      <PhonePageHeader
        back={
          <Button
            variant="ghost"
            size="icon"
            touch
            aria-label={t("back")}
            className="-ms-m shrink-0"
            render={<Link href={back} />}
          >
            <ArrowLeft />
          </Button>
        }
        title={kind ? t(`titles.${kind}`) : t("report")}
        subtitle={customerName}
      />
      <header className="flex items-center gap-m max-md:hidden">
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("back")}
          className="-ms-m shrink-0"
          render={<Link href={back} />}
        >
          <ArrowLeft />
        </Button>
        <h1 className="font-display text-display-xs font-medium">
          {kind ? t(`titles.${kind}`) : t("report")}
        </h1>
        <span className="min-w-0 truncate text-body-m text-muted-foreground">{customerName}</span>
      </header>

      <div className="mt-xl flex flex-col gap-xxl">
        <ReadingSection title={t("what")}>
          <Choices
            label={t("what")}
            value={kind}
            onChange={pick}
            options={INCIDENT_KINDS.map((value) => ({
              value,
              label: t(`kinds.${value}`),
              hint: t(`kindHints.${value}`),
            }))}
          />
        </ReadingSection>

        {kind && consequences ? (
          <>
            <ReadingSection title={t("item")}>
              <Choices
                label={t("item")}
                value={selected}
                onChange={setSelected}
                options={lines.map((candidate) => ({
                  value: lineKey(candidate),
                  label: candidate.name,
                  hint: candidate.identifier ?? undefined,
                  image: (
                    <ProductImage
                      src={candidate.images[0]}
                      alt=""
                      className="h-12 w-16 shrink-0 corner-s"
                    />
                  ),
                }))}
              />
              {showMissing && isMissing.item ? <Missing>{t("pickItem")}</Missing> : null}
            </ReadingSection>

            <ReadingSection title={t("details")}>
              <div className="grid gap-xl">
                <div className="grid grid-cols-2 gap-l">
                  <Field className="grid grid-cols-1 content-start gap-m">
                    <FieldLabel>{t(kind === "accident" ? "day" : "noticedDay")}</FieldLabel>
                    <FieldControl
                      render={
                        <Input
                          type="date"
                          value={day}
                          onChange={(event) => setDay(event.target.value)}
                        />
                      }
                    />
                  </Field>
                  <Field className="grid grid-cols-1 content-start gap-m">
                    <FieldLabel>{t("time")}</FieldLabel>
                    <FieldControl
                      render={
                        <Input
                          type="time"
                          value={time}
                          onChange={(event) => setTime(event.target.value)}
                        />
                      }
                    />
                  </Field>
                </div>
                {showMissing && isMissing.when ? <Missing>{t("pickTime")}</Missing> : null}
                {textField("place", t("place"))}
                {kind === "loss" ? (
                  <Choices
                    label={t("extent")}
                    isTitled
                    value={isWholeItem ? "whole" : "part"}
                    onChange={(extent) => setIsWholeItem(extent === "whole")}
                    options={(["whole", "part"] as const).map((value) => ({
                      value,
                      label: t(`extents.${value}`),
                    }))}
                  />
                ) : null}
                {kind === "defect" ? (
                  <Choices
                    label={t("usability")}
                    isTitled
                    value={usability}
                    onChange={setUsability}
                    options={USABILITIES.map((value) => ({
                      value,
                      label: t(`usabilities.${value}`),
                    }))}
                  />
                ) : null}
                <Field className="grid gap-m">
                  <FieldLabel>{t(`descriptions.${kind}`)}</FieldLabel>
                  <FieldControl
                    render={
                      <Textarea
                        rows={4}
                        maxLength={5000}
                        value={facts.description}
                        aria-invalid={(showMissing && isMissing.description) || undefined}
                        onChange={(event) =>
                          setFacts((old) => ({ ...old, description: event.target.value }))
                        }
                      />
                    }
                  />
                  {showMissing && isMissing.description ? <Missing>{t("describe")}</Missing> : null}
                </Field>
                {kind === "accident" ? (
                  <Field className="grid gap-m">
                    <FieldLabel>{t("othersInvolved")}</FieldLabel>
                    <FieldControl
                      render={
                        <Textarea
                          rows={2}
                          maxLength={2000}
                          value={facts.othersInvolved}
                          onChange={(event) =>
                            setFacts((old) => ({ ...old, othersInvolved: event.target.value }))
                          }
                        />
                      }
                    />
                    <FieldDescription>{t("othersHint")}</FieldDescription>
                  </Field>
                ) : null}
              </div>
            </ReadingSection>

            {withPolice ? (
              <ReadingSection title={t("police")}>
                <div className="grid gap-xl @min-[40rem]/detail:grid-cols-2">
                  {textField("policeReference", t("policeReference"), t("addLater"))}
                  {textField("policeStation", t("policeStation"))}
                </div>
              </ReadingSection>
            ) : null}

            <ReadingSection title={t("photos")}>
              <PhotoCapture photos={photos} onPhotosChange={setPhotos} maxPhotos={10} />
            </ReadingSection>

            <ReadingSection title={t("offer")}>
              <label className="flex min-h-14 items-center justify-between gap-l text-body-m">
                <span>
                  <span className="block font-medium">{t("block")}</span>
                  <span className="block text-body-s text-muted-foreground">
                    {line && !line.productUnitId ? t("blockStock") : t("blockUnit")}
                  </span>
                </span>
                <Switch
                  checked={consequences.isBlocked}
                  onCheckedChange={(isBlocked) => setDecided((old) => ({ ...old, isBlocked }))}
                />
              </label>
              {consequences.isBlocked && line && line.laterBookings.length > 0 ? (
                <div className="mt-m corner-m edge-s border-border p-l">
                  <p className="text-body-m font-medium">
                    {t("laterBookings", { count: line.laterBookings.length })}
                  </p>
                  <ul>
                    {line.laterBookings.map((booking) => (
                      <li key={booking.reservationId}>
                        <Link
                          href={`/dashboard/reservations/${booking.reservationId}`}
                          target="_blank"
                          className="flex min-h-11 items-center text-body-m underline underline-offset-4"
                        >
                          {booking.customerName},{" "}
                          {formatStoreDateRange(booking.startDate, booking.endDate, timezone, intl)}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </ReadingSection>

            <ReadingSection title={t("rent")}>
              <Choices
                label={t("rent")}
                value={consequences.rentDecision}
                onChange={(rentDecision) => setDecided((old) => ({ ...old, rentDecision }))}
                options={RENT_DECISIONS[kind].map((value) => ({
                  value,
                  label: t(`rentDecisions.${value}`),
                }))}
              />
              {hasAmount ? (
                <Field className="mt-l grid max-w-xs gap-m">
                  <FieldLabel>{t("rentReduction")}</FieldLabel>
                  <InputGroup>
                    <FieldControl
                      render={
                        <InputGroupInput
                          inputMode="decimal"
                          autoComplete="off"
                          className="tabular-nums"
                          value={amount}
                          onChange={(event) => {
                            const typed = event.target.value.replace(/[^\d.,]/g, "").slice(0, 10);
                            setDecided((old) => ({ ...old, amount: typed }));
                          }}
                        />
                      }
                    />
                    <InputGroupAddon align="inline-end">
                      <InputGroupText>{getCurrencySymbol(currency)}</InputGroupText>
                    </InputGroupAddon>
                  </InputGroup>
                </Field>
              ) : null}
              <p className="mt-m text-body-s text-muted-foreground">{t("rentNote")}</p>
            </ReadingSection>

            {deposit > 0 ? (
              <ReadingSection
                title={t("deposit", { amount: formatCurrency(deposit, currency, intl) })}
              >
                <Choices
                  label={t("deposit", { amount: formatCurrency(deposit, currency, intl) })}
                  value={consequences.depositDecision}
                  onChange={(depositDecision) => setDecided((old) => ({ ...old, depositDecision }))}
                  options={(["held", "unchanged"] as const).map((value) => ({
                    value,
                    label: t(`depositDecisions.${value}`),
                    hint: t(`depositHints.${value}`),
                  }))}
                />
              </ReadingSection>
            ) : null}

            <div className="flex justify-end gap-m edge-t-s pt-xl max-md:hidden">
              <Button variant="outline" render={<Link href={back} />}>
                {tCommon("cancel")}
              </Button>
              <Button isPending={save.isPending} onClick={() => void submit()}>
                {t("save")}
              </Button>
            </div>
          </>
        ) : null}
      </div>

      {kind ? (
        <PhoneActionBar>
          <Button
            className={cn(PHONE_BUTTON_SHAPE, PHONE_MAIN_BUTTON, STORE_ACCENT_TONE, "flex-1")}
            isPending={save.isPending}
            onClick={() => void submit()}
          >
            {t("save")}
          </Button>
        </PhoneActionBar>
      ) : null}
    </div>
  );
}

const Missing = ({ children }: { children: React.ReactNode }) => (
  <p role="alert" className="mt-s text-body-s text-destructive">
    {children}
  </p>
);

interface ChoicesProps<T extends string> {
  label: string;
  /** Shows the label: no heading says it already. */
  isTitled?: boolean;
  value: T | null;
  onChange: (value: T) => void;
  options: Array<{ value: T; label: string; hint?: string; image?: React.ReactNode }>;
}

/** One choice among lines; the whole line is the target. */
function Choices<T extends string>({ label, isTitled, value, onChange, options }: ChoicesProps<T>) {
  const id = useId();
  return (
    <div>
      {isTitled ? <p className="mb-s text-body-m font-medium">{label}</p> : null}
      <RadioGroup
        aria-label={label}
        className="gap-0 divide-y divide-border edge-y-s"
        value={value ?? ""}
        onValueChange={(next) => {
          const option = options.find((candidate) => candidate.value === next);
          if (option) onChange(option.value);
        }}
      >
        {options.map((option) => (
          <label
            key={option.value}
            htmlFor={`${id}-${option.value}`}
            className="flex min-h-14 cursor-pointer items-center gap-l py-m"
          >
            {option.image}
            <span className="min-w-0 flex-1">
              <span className="block text-body-m font-medium break-words">{option.label}</span>
              {option.hint ? (
                <span className="block text-body-s text-muted-foreground">{option.hint}</span>
              ) : null}
            </span>
            <Radio id={`${id}-${option.value}`} value={option.value} />
          </label>
        ))}
      </RadioGroup>
    </div>
  );
}
