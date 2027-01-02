"use client";

import { useState } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { useStore } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import type { CompanyField } from "@louez/api/contracts/company-fields";
import type {
  RentalContractAbroad,
  RentalContractAddition,
  RentalContractSection,
  RentalContractTemplate,
  RentalContractValues,
} from "@louez/types";
import { Button, Input, Switch, toastManager } from "@louez/ui";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@louez/ui/components/alert";
import { Field, FieldControl, FieldDescription, FieldLabel } from "@louez/ui/components/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@louez/ui/components/input-group";
import { ListItem, ListItemChevron } from "@louez/ui/components/list";
import {
  RadioCard,
  RadioCardContent,
  RadioCardDescription,
  RadioCardGroup,
  RadioCardTitle,
} from "@louez/ui/components/radio-card";
import { SegmentedControl, SegmentedControlItem } from "@louez/ui/components/segmented-control";
import { ExternalLinkIcon, WarningIcon } from "@louez/ui/icons";
import {
  RENTAL_CONTRACT_VALUE_PLACEHOLDERS,
  cn,
  defaultRentalContract,
  getCurrencySymbol,
  isRentalContractSectionListed,
  missingRentalContractValues,
  rentalContractInsurance,
  rentalContractPlaceholdersIn,
  withRentalContractInsurance,
  type RentalContractInsurance,
} from "@louez/utils";

import { FloatingSaveBar } from "@/components/dashboard/floating-save-bar";
import { SettingsSection } from "@/components/dashboard/settings-section";
import { RootError } from "@/components/form/root-error";
import { useAppForm } from "@/hooks/form/form";
import { useUnsavedChanges } from "@/hooks/form/use-unsaved-changes";
import { apiErrorText } from "@/lib/orpc/errors";
import { orpc } from "@/lib/orpc/react";

import { RentalContractSectionDialog } from "./rental-contract-section-dialog";

interface RentalContractFormProps {
  template: RentalContractTemplate;
  /** False until the store saved its terms once: its contracts do not print them yet. */
  isActive: boolean;
  categories: Array<{ id: string; name: string }>;
  currency: string;
  missingCompanyFields: CompanyField[];
}

type NumberKey = {
  [Key in keyof RentalContractValues]: RentalContractValues[Key] extends number | null
    ? Key
    : never;
}[keyof RentalContractValues];
type AmountKey = "cleaningFee" | "ownExpenses" | "excess";

const INSURANCE: RentalContractInsurance[] = ["open", "no", "yes"];

const ABROAD: RentalContractAbroad[] = ["forbidden", "on_request", "allowed"];

/** What a person types ("40,5") as the contract stores it ("40.5"); null when empty. */
const toAmount = (typed: string): string | null => {
  const match = typed.replace(",", ".").match(/^\d{1,6}(\.\d{0,2})?/);
  return match ? match[0].replace(/\.$/, "") : null;
};

/**
 * The rental terms: the figures they print, then each section, switched on or
 * off and edited one at a time. Nothing blocks a save: a value left open
 * leaves its paragraph out, and the page says so.
 */
export function RentalContractForm({
  template,
  isActive,
  categories,
  currency,
  missingCompanyFields,
}: RentalContractFormProps) {
  const router = useRouter();
  const t = useTranslations("dashboard.settings.rentalContract");
  const tCompany = useTranslations("dashboard.settings.companyIdentity");
  const tSettings = useTranslations("dashboard.settings");
  const tErrors = useTranslations("errors");
  const [rootError, setRootError] = useState<string | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const save = useMutation(orpc.dashboard.settings.updateRentalContract.mutationOptions());

  const form = useAppForm({
    defaultValues: template,
    onSubmit: async ({ value }) => {
      setRootError(null);
      try {
        await save.mutateAsync(value);
      } catch (error) {
        setRootError(apiErrorText(error, tErrors));
        return;
      }
      toastManager.add({ title: tSettings("settingsSaved"), type: "success" });
      form.options.defaultValues = value;
      form.reset();
      router.refresh();
    },
  });
  const { isDirty, changeCount } = useUnsavedChanges(form);
  const value = useStore(form.store, (state) => state.values);
  const missing = missingRentalContractValues(value);
  const symbol = getCurrencySymbol(currency);

  const setValue = <Key extends keyof RentalContractValues>(
    key: Key,
    next: RentalContractValues[Key],
  ) => form.setFieldValue("values", { ...form.state.values.values, [key]: next });

  /** A section or an addition, by its key, with what changes on it. */
  const change = (key: string, patch: Partial<RentalContractAddition>) => {
    const { sections, additions } = form.state.values;
    form.setFieldValue(
      "sections",
      sections.map((section) =>
        section.key === key
          ? { ...section, ...(patch as Partial<RentalContractSection>) }
          : section,
      ),
    );
    form.setFieldValue(
      "additions",
      additions.map((addition) => (addition.key === key ? { ...addition, ...patch } : addition)),
    );
  };

  const numberField = (key: NumberKey, unit: string, { min = 1, isOptional = false } = {}) => (
    <ValueField
      label={t(`values.${key}`)}
      unit={unit}
      value={value.values[key] === null ? "" : String(value.values[key])}
      hint={value.values[key] === null ? t("notSet") : undefined}
      onChange={(typed) => {
        const digits = typed.replace(/\D/g, "").slice(0, 3);
        if (digits === "") {
          if (isOptional) setValue(key, null as RentalContractValues[typeof key]);
          return;
        }
        setValue(key, Math.max(min, Number(digits)) as RentalContractValues[typeof key]);
      }}
    />
  );
  const amountField = (key: AmountKey) => (
    <AmountField
      key={key}
      label={t(`values.${key}`)}
      unit={symbol}
      value={value.values[key]}
      hint={value.values[key] === null ? t("notSet") : undefined}
      onChange={(amount) => setValue(key, amount)}
    />
  );

  /** What a section still needs, in the words of the values above. */
  const gapsOf = (section: RentalContractSection) => {
    if (!section.enabled) return [];
    const { known, unknown } = rentalContractPlaceholdersIn(section.text);
    return [
      ...missing
        .filter((key) => known.includes(RENTAL_CONTRACT_VALUE_PLACEHOLDERS[key]))
        .map((key) => t("missingValue", { name: t(`values.${key}`) })),
      ...unknown.map((name) => t("unknownName", { name: `[${name}]` })),
    ];
  };
  const insurance = rentalContractInsurance(value);
  const openSection = [...value.sections, ...value.additions].find(({ key }) => key === openKey);

  const row = (
    section: RentalContractSection | RentalContractAddition,
    number: number | null,
    note?: string,
  ) => {
    const gaps = gapsOf(section);
    return (
      <ListItem
        key={section.key}
        density="none"
        render={<li />}
        className="flex min-h-14 items-center gap-l py-s"
      >
        <button
          type="button"
          onClick={() => setOpenKey(section.key)}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-l text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="w-5 shrink-0 text-body-m text-muted-foreground tabular-nums">
            {number}
          </span>
          <span className="min-w-0 flex-1">
            <span
              className={cn(
                "block text-body-m font-medium break-words",
                !section.enabled && "text-muted-foreground",
              )}
            >
              {section.title}
            </span>
            {note ? <span className="block text-body-s text-muted-foreground">{note}</span> : null}
            {gaps.map((gap) => (
              <span key={gap} className="block text-body-s text-warning-ink">
                {gap}
              </span>
            ))}
          </span>
        </button>
        <Switch
          checked={section.enabled}
          onCheckedChange={(enabled) => change(section.key, { enabled })}
          aria-label={t("printSection", { title: section.title })}
        />
        <ListItemChevron />
      </ListItem>
    );
  };
  let number = 0;

  return (
    <form.AppForm>
      <form.Form className="space-y-xl sm:space-y-xxl">
        <RootError error={rootError} />

        {missingCompanyFields.length > 0 ? (
          <Alert variant="warning">
            <WarningIcon aria-hidden />
            <AlertTitle>{t("companyMissing")}</AlertTitle>
            <AlertDescription>
              {missingCompanyFields.map((field) => tCompany(`missingNames.${field}`)).join(", ")}
            </AlertDescription>
            <AlertAction>
              <Button variant="outline" touch render={<Link href="/dashboard/settings/company" />}>
                {tCompany("edit")}
              </Button>
            </AlertAction>
          </Alert>
        ) : null}

        <div className="grid justify-items-start gap-l">
          <p className="max-w-prose text-body-m text-muted-foreground">
            {isActive ? t("activeNote") : t("inactiveNote")} {t("legalReview")}
          </p>
          <div className="flex flex-wrap gap-m">
            {isActive ? null : (
              <Button
                type="button"
                touch
                isPending={save.isPending}
                onClick={() => void form.handleSubmit()}
              >
                {t("activate")}
              </Button>
            )}
            <PreviewButton template={value} label={t("preview")} />
          </div>
        </div>

        <SettingsSection title={t("values.title")} description={t("values.description")}>
          <div className="grid gap-xl">
            <div className="grid grid-cols-1 gap-xl @md/section:grid-cols-2">
              {amountField("cleaningFee")}
              {numberField("minimumAge", t("units.years"), { isOptional: true })}
              {numberField("lateReturnDays", t("units.dailyPrices"))}
              {numberField("freeCancellationHours", t("units.hoursBefore"), {
                min: 0,
                isOptional: true,
              })}
              {numberField("lateCancellationDays", t("units.dailyPrices"))}
              {amountField("ownExpenses")}
            </div>
            <Field className="grid gap-m">
              <FieldLabel id="abroad-label" htmlFor={undefined}>
                {t("values.abroad")}
              </FieldLabel>
              <SegmentedControl<RentalContractAbroad>
                fullWidth
                aria-labelledby="abroad-label"
                value={value.values.abroad}
                onValueChange={(next) => setValue("abroad", next)}
              >
                {ABROAD.map((option) => (
                  <SegmentedControlItem key={option} value={option}>
                    {t(`abroad.${option}`)}
                  </SegmentedControlItem>
                ))}
              </SegmentedControl>
            </Field>
            <div className="grid gap-m">
              <p id="insurance-label" className="text-body-m font-medium">
                {t("insured")}
              </p>
              <RadioCardGroup
                aria-labelledby="insurance-label"
                density="row"
                value={insurance}
                onValueChange={(next) =>
                  form.setFieldValue(
                    "sections",
                    withRentalContractInsurance(value.sections, next as RentalContractInsurance),
                  )
                }
              >
                {INSURANCE.map((answer) => (
                  <RadioCard key={answer} value={answer}>
                    <RadioCardContent>
                      <RadioCardTitle>{t(`insurance.${answer}`)}</RadioCardTitle>
                      <RadioCardDescription>{t(`insurance.${answer}Hint`)}</RadioCardDescription>
                    </RadioCardContent>
                  </RadioCard>
                ))}
              </RadioCardGroup>
            </div>
            {insurance === "yes" ? (
              <div className="grid grid-cols-1 gap-xl @md/section:grid-cols-2">
                <Field className="grid content-start gap-m">
                  <FieldLabel>{t("values.insuranceScope")}</FieldLabel>
                  <FieldControl
                    render={
                      <Input
                        value={value.values.insuranceScope ?? ""}
                        maxLength={300}
                        placeholder={t("insuranceScopePlaceholder")}
                        onChange={(event) => setValue("insuranceScope", event.target.value || null)}
                      />
                    }
                  />
                  {value.values.insuranceScope ? null : (
                    <FieldDescription className="text-warning-ink">{t("notSet")}</FieldDescription>
                  )}
                </Field>
                {amountField("excess")}
              </div>
            ) : null}
            <p className="text-body-s text-muted-foreground">{t("values.shared")}</p>
          </div>
        </SettingsSection>

        <SettingsSection title={t("sections.title")} description={t("sections.description")}>
          <ol className="divide-y divide-border">
            {value.sections
              .filter(isRentalContractSectionListed)
              .map((section) => row(section, section.enabled ? ++number : null))}
          </ol>
        </SettingsSection>

        <SettingsSection title={t("additions.title")} description={t("additions.description")}>
          <ul className="divide-y divide-border">
            {value.additions.map((addition) => {
              const names = categories
                .filter(({ id }) => addition.categoryIds.includes(id))
                .map(({ name }) => name);
              return row(
                addition,
                null,
                names.length > 0
                  ? t("additions.onlyFor", { category: names.join(", ") })
                  : t("additions.noCategory"),
              );
            })}
          </ul>
        </SettingsSection>

        <Button
          type="button"
          variant="outline"
          touch
          onClick={() => {
            const defaults = defaultRentalContract();
            form.setFieldValue("sections", defaults.sections);
            form.setFieldValue(
              "additions",
              defaults.additions.map((addition) => ({
                ...addition,
                categoryIds:
                  value.additions.find(({ key }) => key === addition.key)?.categoryIds ?? [],
              })),
            );
          }}
        >
          {t("resetAll")}
        </Button>

        {openSection ? (
          <RentalContractSectionDialog
            section={openSection}
            categories={categories}
            onSave={(patch) => {
              change(openSection.key, patch);
              setOpenKey(null);
            }}
            onClose={() => setOpenKey(null)}
          />
        ) : null}

        <FloatingSaveBar
          isDirty={isDirty}
          changeCount={changeCount}
          isLoading={save.isPending}
          onReset={() => form.reset()}
        />
      </form.Form>
    </form.AppForm>
  );
}

/** Opens the contract as it would print now, unsaved changes included, on sample data. */
function PreviewButton({ template, label }: { template: RentalContractTemplate; label: string }) {
  const openPreview = () => {
    // A form post is what opens a PDF in a tab of its own on a phone as well.
    const post = document.createElement("form");
    post.method = "post";
    post.action = "/api/rental-contract/preview";
    post.target = "_blank";
    const field = document.createElement("input");
    field.type = "hidden";
    field.name = "template";
    field.value = JSON.stringify(template);
    post.append(field);
    document.body.append(post);
    post.submit();
    post.remove();
  };
  return (
    <Button type="button" variant="outline" touch onClick={openPreview}>
      {label}
      <ExternalLinkIcon aria-hidden />
    </Button>
  );
}

interface ValueFieldProps {
  label: string;
  unit: string;
  value: string;
  hint?: string;
  inputMode?: "numeric" | "decimal";
  onChange: (typed: string) => void;
}

function ValueField({
  label,
  unit,
  value,
  hint,
  inputMode = "numeric",
  onChange,
}: ValueFieldProps) {
  return (
    <Field className="grid content-start gap-m">
      <FieldLabel>{label}</FieldLabel>
      <InputGroup>
        <FieldControl
          render={
            <InputGroupInput
              inputMode={inputMode}
              autoComplete="off"
              className="tabular-nums"
              value={value}
              onChange={(event) => onChange(event.target.value)}
            />
          }
        />
        <InputGroupAddon align="inline-end">
          <InputGroupText>{unit}</InputGroupText>
        </InputGroupAddon>
      </InputGroup>
      {hint ? <FieldDescription className="text-warning-ink">{hint}</FieldDescription> : null}
    </Field>
  );
}

/** An amount, kept as typed ("40,") while it is being written. */
function AmountField({
  value,
  onChange,
  ...props
}: Omit<ValueFieldProps, "value" | "onChange" | "inputMode"> & {
  value: string | null;
  onChange: (amount: string | null) => void;
}) {
  const [draft, setDraft] = useState(value?.replace(".", ",") ?? "");
  const shown = toAmount(draft) === value ? draft : (value?.replace(".", ",") ?? "");
  return (
    <ValueField
      {...props}
      inputMode="decimal"
      value={shown}
      onChange={(typed) => {
        const clean = typed.replace(/[^\d.,]/g, "");
        setDraft(clean);
        onChange(toAmount(clean));
      }}
    />
  );
}
