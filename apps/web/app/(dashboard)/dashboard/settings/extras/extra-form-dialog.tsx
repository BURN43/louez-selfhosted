"use client";

import { type ReactNode, useId, useState } from "react";

import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import {
  Button,
  Dialog,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
  Input,
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
  Label,
  Switch,
  Textarea,
  toastManager,
} from "@louez/ui";
import { FieldError } from "@louez/ui/components/field";
import { SegmentedControl, SegmentedControlItem } from "@louez/ui/components/segmented-control";

import { CustomerFieldTargetPicker } from "@/app/(dashboard)/dashboard/settings/customer-fields/customer-field-target-picker";
import { apiErrorText } from "@/lib/orpc/errors";
import { orpc } from "@/lib/orpc/react";

import { type ExtraFormValues, getExtraFormErrors, toSaveExtraInput } from "./util.extra-form";

interface ExtraFormDialogProps {
  /** The extra to edit, or a template's first values; null when closed. */
  initial: ExtraFormValues | null;
  onClose: () => void;
  currencySymbol: string;
}

export const ExtraFormDialog = ({ initial, onClose, currencySymbol }: ExtraFormDialogProps) => {
  const t = useTranslations("dashboard.settings.extras");
  return (
    <Dialog open={initial !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogPopup className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{initial?.id ? t("editTitle") : t("add")}</DialogTitle>
        </DialogHeader>
        {/* Mounted with each opening, so the form starts from what was opened. */}
        {initial ? (
          <ExtraForm initial={initial} onDone={onClose} currencySymbol={currencySymbol} />
        ) : null}
      </DialogPopup>
    </Dialog>
  );
};

const FormRow = ({
  label,
  htmlFor,
  hint,
  error,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) => (
  <div className="flex flex-col gap-m">
    <Label htmlFor={htmlFor}>{label}</Label>
    {children}
    {hint ? <p className="text-body-s text-muted-foreground">{hint}</p> : null}
    <FieldError>{error}</FieldError>
  </div>
);

const ExtraForm = ({
  initial,
  onDone,
  currencySymbol,
}: {
  initial: ExtraFormValues;
  onDone: () => void;
  currencySymbol: string;
}) => {
  const t = useTranslations("dashboard.settings.extras");
  const tCommon = useTranslations("common");
  const tErrors = useTranslations("errors");
  const router = useRouter();
  const id = useId();
  const [form, setForm] = useState(initial);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const save = useMutation(orpc.dashboard.extras.save.mutationOptions());

  const set = (patch: Partial<ExtraFormValues>) => setForm((current) => ({ ...current, ...patch }));
  const errors = isSubmitted ? getExtraFormErrors(form) : [];
  const isMileage = form.kind === "mileage";

  const handleSave = () => {
    setIsSubmitted(true);
    if (getExtraFormErrors(form).length > 0) return;
    save.mutate(toSaveExtraInput(form, t("driverFieldLabel")), {
      onSuccess: () => {
        toastManager.add({ title: t("saved"), type: "success" });
        onDone();
        router.refresh();
      },
      onError: (error) => toastManager.add({ title: apiErrorText(error, tErrors), type: "error" }),
    });
  };

  const figure = (key: "price" | "includedKm" | "extraKmPrice", unit: string) => (
    <InputGroup className="min-w-0 flex-1">
      <InputGroupInput
        id={`${id}-${key}`}
        inputMode={key === "includedKm" ? "numeric" : "decimal"}
        autoComplete="off"
        className="tabular-nums"
        value={form[key]}
        onChange={(event) =>
          set({
            [key]: event.target.value.replace(key === "includedKm" ? /\D/g : /[^\d.,]/g, ""),
          })
        }
        aria-invalid={errors.some((error) => error === key) || undefined}
      />
      <InputGroupAddon align="inline-end">
        <InputGroupText>{unit}</InputGroupText>
      </InputGroupAddon>
    </InputGroup>
  );

  return (
    <>
      <DialogPanel className="space-y-xxl">
        <FormRow
          label={t("name")}
          htmlFor={`${id}-name`}
          error={errors.includes("name") ? t("nameRequired") : undefined}
        >
          <Input
            id={`${id}-name`}
            value={form.name}
            maxLength={255}
            onChange={(event) => set({ name: event.target.value })}
            aria-invalid={errors.includes("name") || undefined}
          />
        </FormRow>

        <FormRow
          label={t("descriptionLabel")}
          htmlFor={`${id}-description`}
          hint={form.kind === "driver" ? t("driverHint") : t("descriptionHint")}
        >
          <Textarea
            id={`${id}-description`}
            value={form.description}
            maxLength={500}
            rows={3}
            onChange={(event) => set({ description: event.target.value })}
          />
        </FormRow>

        {isMileage ? (
          <FormRow
            label={t("includedKm")}
            htmlFor={`${id}-includedKm`}
            hint={t("includedKmHint")}
            error={errors.includes("includedKm") ? t("includedKmRequired") : undefined}
          >
            <label className="flex min-h-11 items-center justify-between gap-l text-body-m">
              {t("unlimited")}
              <Switch
                checked={form.isUnlimited}
                onCheckedChange={(isUnlimited) => set({ isUnlimited })}
              />
            </label>
            {form.isUnlimited ? null : figure("includedKm", "km")}
          </FormRow>
        ) : null}

        {isMileage && !form.isUnlimited ? (
          <FormRow
            label={t("extraKmPrice")}
            htmlFor={`${id}-extraKmPrice`}
            hint={t("extraKmPriceHint")}
          >
            {figure("extraKmPrice", `${currencySymbol}/km`)}
          </FormRow>
        ) : null}

        <FormRow
          label={t("price")}
          htmlFor={`${id}-price`}
          error={errors.includes("price") ? t("priceRequired") : undefined}
        >
          <div className="flex flex-wrap items-center gap-m">
            {figure("price", currencySymbol)}
            <SegmentedControl
              aria-label={t("priceKind")}
              value={form.priceKind}
              onValueChange={(next) => set({ priceKind: next as ExtraFormValues["priceKind"] })}
              className="shrink-0"
            >
              <SegmentedControlItem value="day">{t("perDay")}</SegmentedControlItem>
              <SegmentedControlItem value="fixed">{t("once")}</SegmentedControlItem>
            </SegmentedControl>
          </div>
        </FormRow>

        <FormRow label={t("chargePer")}>
          <SegmentedControl
            className="self-start"
            aria-label={t("chargePer")}
            value={form.chargePer}
            onValueChange={(next) => set({ chargePer: next as ExtraFormValues["chargePer"] })}
          >
            <SegmentedControlItem value="booking">{t("perBooking")}</SegmentedControlItem>
            <SegmentedControlItem value="item">{t("perItem")}</SegmentedControlItem>
          </SegmentedControl>
        </FormRow>

        <FormRow
          label={t("appliesTo")}
          error={errors.includes("targets") ? t("targetsRequired") : undefined}
        >
          <SegmentedControl
            className="self-start"
            aria-label={t("appliesTo")}
            value={form.appliesToAll ? "all" : "some"}
            onValueChange={(next) => set({ appliesToAll: next === "all" })}
          >
            <SegmentedControlItem value="all">{t("allDevices")}</SegmentedControlItem>
            <SegmentedControlItem value="some">{t("someDevices")}</SegmentedControlItem>
          </SegmentedControl>
          {form.appliesToAll ? null : (
            <CustomerFieldTargetPicker
              id={`${id}-targets`}
              value={form.targets}
              onChange={(targets) => set({ targets })}
            />
          )}
        </FormRow>

        <FormRow label={t("choiceGroup")} htmlFor={`${id}-group`} hint={t("choiceGroupHint")}>
          <Input
            id={`${id}-group`}
            value={form.choiceGroup}
            maxLength={60}
            onChange={(event) => set({ choiceGroup: event.target.value })}
          />
        </FormRow>

        <label className="flex min-h-11 items-center justify-between gap-l text-body-m font-medium">
          {t("activeLabel")}
          <Switch checked={form.isActive} onCheckedChange={(isActive) => set({ isActive })} />
        </label>
      </DialogPanel>
      <DialogFooter>
        <Button variant="ghost" onClick={onDone}>
          {tCommon("cancel")}
        </Button>
        <Button onClick={handleSave} isPending={save.isPending}>
          {tCommon("save")}
        </Button>
      </DialogFooter>
    </>
  );
};
