"use client";

import { useState } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { useStore } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import {
  COMPANY_FIELDS_BY_DOCUMENT,
  type CompanyDocument,
  type CompanyField,
} from "@louez/api/contracts/company-fields";
import type { CompanyIdentity } from "@louez/api/services/company-identity";
import { SelectItem, toastManager } from "@louez/ui";
import { Alert, AlertDescription, AlertTitle } from "@louez/ui/components/alert";
import { ListItemChevron } from "@louez/ui/components/list";
import { WarningIcon } from "@louez/ui/icons";
import { companyIdentitySchema } from "@louez/validations";

import { FloatingSaveBar } from "@/components/dashboard/floating-save-bar";
import { SettingsRow, SettingsSection } from "@/components/dashboard/settings-section";
import { RootError } from "@/components/form/root-error";
import { useAppForm } from "@/hooks/form/form";
import { useUnsavedChanges } from "@/hooks/form/use-unsaved-changes";
import { apiErrorText } from "@/lib/orpc/errors";
import { orpc } from "@/lib/orpc/react";

/** German legal forms, in German: they are names, not words to translate. */
const LEGAL_FORMS = [
  "Einzelunternehmen",
  "e. K.",
  "GbR",
  "OHG",
  "KG",
  "GmbH",
  "UG (haftungsbeschränkt)",
  "GmbH & Co. KG",
  "AG",
  "eG",
  "e. V.",
];

const DOCUMENT_LINKS: Record<CompanyDocument, string> = {
  contract: "/dashboard/settings/contract",
  inspection: "/dashboard/settings/inspections",
  legalNotice: "/online-store/legal",
};

/**
 * Everything that names the company, asked for once: the contract, the
 * inspection reports, the legal notice and the storefront read it from here.
 * It saves with gaps, and says what is missing and where it will show.
 */
export function CompanyIdentityForm({ identity }: { identity: CompanyIdentity }) {
  const router = useRouter();
  const t = useTranslations("dashboard.settings.companyIdentity");
  const tSettings = useTranslations("dashboard.settings");
  const tErrors = useTranslations("errors");
  const tValidation = useTranslations("validation");
  const [rootError, setRootError] = useState<string | null>(null);
  const save = useMutation(orpc.dashboard.settings.updateCompanyIdentity.mutationOptions());

  const form = useAppForm({
    defaultValues: {
      legalName: identity.missing.includes("legalName") ? "" : identity.name,
      legalForm: identity.legalForm ?? "",
      ownerName: identity.ownerName ?? "",
      street: identity.street ?? "",
      postalCode: identity.postalCode ?? "",
      city: identity.city ?? "",
      isPickupHere: identity.pickupAddress === null,
      pickupAddress: identity.pickupAddress ?? "",
      phone: identity.phone ?? "",
      email: identity.email ?? "",
      smallBusiness: identity.smallBusiness,
      taxNumber: identity.taxNumber ?? "",
      vatNumber: identity.vatNumber ?? "",
      registerCourt: identity.registerCourt ?? "",
      registerNumber: identity.registerNumber ?? "",
    },
    validators: {
      onSubmit: ({ value }) => {
        const result = companyIdentitySchema.safeParse(value);
        if (result.success) return undefined;
        return {
          fields: Object.fromEntries(
            result.error.issues.map((issue) => [
              String(issue.path[0]),
              issue.path[0] === "legalName" ? tValidation("required") : tValidation("email"),
            ]),
          ),
        };
      },
    },
    onSubmit: async ({ value: { isPickupHere, ...value } }) => {
      setRootError(null);
      try {
        await save.mutateAsync({
          ...value,
          pickupAddress: isPickupHere ? "" : value.pickupAddress,
        });
      } catch (error) {
        setRootError(apiErrorText(error, tErrors));
        return;
      }
      toastManager.add({ title: tSettings("settingsSaved"), type: "success" });
      form.options.defaultValues = { ...form.state.values };
      form.reset();
      router.refresh();
    },
  });
  const { isDirty, changeCount } = useUnsavedChanges(form);
  const values = useStore(form.store, (state) => state.values);

  const isMissing: Record<CompanyField, boolean> = {
    legalName: !values.legalName.trim(),
    legalForm: !values.legalForm.trim(),
    ownerName: !values.ownerName.trim(),
    address: !values.street.trim() || !values.postalCode.trim() || !values.city.trim(),
    phone: !values.phone.trim(),
    email: !values.email.trim(),
    taxNumber: !values.taxNumber.trim() && !values.vatNumber.trim(),
  };
  const missing = (Object.keys(isMissing) as CompanyField[]).filter((field) => isMissing[field]);
  const names = (fields: readonly CompanyField[]) =>
    fields.map((field) => t(`missingNames.${field}`)).join(", ");
  /** A hint under a field that is still empty. */
  const hint = (field: CompanyField, otherwise?: string) =>
    isMissing[field] ? t(`missingHints.${field}`) : otherwise;
  const legalForms =
    identity.legalForm && !LEGAL_FORMS.includes(identity.legalForm)
      ? [identity.legalForm, ...LEGAL_FORMS]
      : LEGAL_FORMS;

  return (
    <form.AppForm>
      <form.Form className="space-y-xl sm:space-y-xxl">
        <RootError error={rootError} />

        {missing.length > 0 ? (
          <Alert variant="warning">
            <WarningIcon aria-hidden />
            <AlertTitle>{t("missing", { count: missing.length })}</AlertTitle>
            <AlertDescription>{names(missing)}</AlertDescription>
          </Alert>
        ) : null}

        <SettingsSection title={t("name.title")}>
          <div className="grid gap-xl">
            <form.AppField name="legalName">
              {(field) => (
                <field.Input
                  label={t("name.legalName")}
                  autoComplete="organization"
                  description={hint("legalName")}
                />
              )}
            </form.AppField>
            <form.AppField name="legalForm">
              {(field) => (
                <field.Select
                  label={t("name.legalForm")}
                  placeholder={t("name.choose")}
                  description={hint("legalForm")}
                  className="pointer-coarse:min-h-11"
                >
                  {legalForms.map((legalForm) => (
                    <SelectItem key={legalForm} value={legalForm}>
                      {legalForm}
                    </SelectItem>
                  ))}
                </field.Select>
              )}
            </form.AppField>
            <form.AppField name="ownerName">
              {(field) => (
                <field.Input
                  label={t("name.owner")}
                  autoComplete="name"
                  description={hint("ownerName", t("name.ownerHint"))}
                />
              )}
            </form.AppField>
          </div>
        </SettingsSection>

        <SettingsSection title={t("address.title")}>
          <div className="grid gap-xl">
            <form.AppField name="street">
              {(field) => <field.Input label={t("address.street")} autoComplete="street-address" />}
            </form.AppField>
            <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-l">
              <form.AppField name="postalCode">
                {(field) => (
                  <field.Input
                    label={t("address.postalCode")}
                    inputMode="numeric"
                    autoComplete="postal-code"
                  />
                )}
              </form.AppField>
              <form.AppField name="city">
                {(field) => <field.Input label={t("address.city")} autoComplete="address-level2" />}
              </form.AppField>
            </div>
            {isMissing.address ? (
              <p className="text-muted-foreground text-body-m">{t("missingHints.address")}</p>
            ) : null}
          </div>
          <form.AppField name="isPickupHere">
            {(field) => (
              <field.Switch
                variant="row"
                label={t("address.pickupHere")}
                description={t("address.pickupHereHint")}
              />
            )}
          </form.AppField>
          {values.isPickupHere ? null : (
            <form.AppField name="pickupAddress">
              {(field) => <field.Input label={t("address.pickup")} />}
            </form.AppField>
          )}
        </SettingsSection>

        <SettingsSection title={t("contact.title")}>
          <div className="grid gap-xl">
            <form.AppField name="phone">
              {(field) => (
                <field.Input
                  label={t("contact.phone")}
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  description={hint("phone")}
                />
              )}
            </form.AppField>
            <form.AppField name="email">
              {(field) => (
                <field.Input
                  label={t("contact.email")}
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  description={hint("email")}
                />
              )}
            </form.AppField>
          </div>
        </SettingsSection>

        <SettingsSection title={t("tax.title")}>
          <form.AppField name="smallBusiness">
            {(field) => (
              <field.Switch
                variant="row"
                label={t("tax.smallBusiness")}
                description={t("tax.smallBusinessHint")}
              />
            )}
          </form.AppField>
          <div className="grid gap-xl">
            <form.AppField name="taxNumber">
              {(field) => (
                <field.Input label={t("tax.taxNumber")} description={hint("taxNumber")} />
              )}
            </form.AppField>
            <form.AppField name="vatNumber">
              {(field) => <field.Input label={t("tax.vatNumber")} placeholder="DE123456789" />}
            </form.AppField>
          </div>
        </SettingsSection>

        <SettingsSection
          title={t("register.title")}
          description={t("register.description")}
          collapsible
          defaultOpen={Boolean(identity.registerCourt || identity.registerNumber)}
        >
          <div className="grid gap-xl">
            <form.AppField name="registerCourt">
              {(field) => <field.Input label={t("register.court")} />}
            </form.AppField>
            <form.AppField name="registerNumber">
              {(field) => <field.Input label={t("register.number")} placeholder="HRB 12345" />}
            </form.AppField>
          </div>
        </SettingsSection>

        <SettingsSection title={t("usedIn.title")}>
          {(Object.keys(DOCUMENT_LINKS) as CompanyDocument[]).map((document) => {
            const gaps = COMPANY_FIELDS_BY_DOCUMENT[document].filter((field) => isMissing[field]);
            return (
              <SettingsRow
                key={document}
                layout="inline"
                label={
                  <Link
                    href={DOCUMENT_LINKS[document]}
                    className="-my-m inline-flex min-h-11 items-center"
                  >
                    {t(`usedIn.${document}`)}
                  </Link>
                }
                description={
                  gaps.length > 0 ? t("usedIn.missing", { fields: names(gaps) }) : t("usedIn.done")
                }
                control={<ListItemChevron />}
              />
            );
          })}
          <SettingsRow
            layout="inline"
            label={
              <Link
                href="/dashboard/settings/company/region"
                className="-my-m inline-flex min-h-11 items-center"
              >
                {t("region.title")}
              </Link>
            }
            control={<ListItemChevron />}
          />
        </SettingsSection>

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
