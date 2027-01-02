"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

import { useRouter } from "next/navigation";

import { revalidateLogic } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { AlertCircleIcon, ArrowLeftIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import {
  SERVICE_REQUEST_MESSAGE_MAX,
  SERVICE_REQUEST_URGENCIES,
  buildServiceRequestSteps,
  type ServiceRequestInput,
} from "@louez/api/contracts/service-requests";
import { Alert, AlertDescription, Button } from "@louez/ui";
import { Checkbox } from "@louez/ui/components/checkbox";
import { Field, FieldError } from "@louez/ui/components/field";
import { RadioCard, RadioCardGroup, RadioCardTitle } from "@louez/ui/components/radio-card";
import { cn } from "@louez/utils";
import type { CategoryIcon as CategoryIconName } from "@louez/validations";

import { CategoryIcon } from "@/components/categories/category-icon";
import { StorefrontLink } from "@/components/storefront/ui/storefront-link";
import { useStore } from "@/contexts/store-context";
import { getFieldError } from "@/hooks/form/form-context";
import { useAppForm } from "@/hooks/form/form";
import { useCloseOnBack } from "@/hooks/use-close-on-back";
import { sendServiceRequest, ServiceRequestFailure } from "@/lib/storefront/send-service-request";
import { resolveStorefrontHref } from "@/lib/util.storefront-href";

import { ServiceRequestPhotos } from "./service-request-photos";

interface ServiceRequestFormProps {
  storeSlug: string;
  storeName: string;
  /** The store's calendar day: no day before it can be wished for. */
  today: string;
  services: { id: string; name: string; icon: CategoryIconName }[];
  chosenId?: string;
}

const STEPS = 3;
const FIELD_CLASS_NAME = "h-12 items-center text-body-l [&_input]:h-full [&_input]:leading-normal";
const BUTTON_CLASS_NAME = "h-12 w-full sm:w-auto sm:min-w-44";
const VALIDATION = revalidateLogic({ mode: "submit", modeAfterSubmission: "change" });

/**
 * Three short steps: which service, what is to be done, how to reach the
 * customer. Each is checked on its own; what was typed stays when going back.
 */
export const ServiceRequestForm = ({
  storeSlug,
  storeName,
  today,
  services,
  chosenId,
}: ServiceRequestFormProps) => {
  const t = useTranslations("storefront.services");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const { basePath = "" } = useStore();
  const schemas = buildServiceRequestSteps((issue) => t(`errors.${issue}`));
  const [step, setStep] = useState(0);
  const [submissionKey] = useState(() => crypto.randomUUID());
  const [photos, setPhotos] = useState<File[]>([]);
  const [website, setWebsite] = useState("");
  const headingRef = useRef<HTMLHeadingElement>(null);

  const goTo = (next: number) => {
    send.reset();
    setStep(next);
  };
  // The phone's back button goes back a step instead of leaving the form.
  useCloseOnBack(step > 0, () => goTo(0));
  useCloseOnBack(step > 1, () => goTo(1));

  const isFirstRender = useRef(true);
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    headingRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [step]);

  const send = useMutation({
    mutationFn: (values: ServiceRequestInput) =>
      sendServiceRequest({ storeSlug, values, photos, website }),
    onSuccess: ({ id }) =>
      router.replace(resolveStorefrontHref(basePath, `/leistungen/anfrage/${id}`)),
  });

  const choice = useAppForm({
    defaultValues: { serviceIds: chosenId ? [chosenId] : ([] as string[]) },
    validators: { onDynamic: schemas.choice },
    validationLogic: VALIDATION,
    onSubmit: () => goTo(1),
  });
  const work = useAppForm({
    defaultValues: {
      message: "",
      urgency: "flexible" as ServiceRequestInput["urgency"],
      wishedDate: "",
    },
    validators: { onDynamic: schemas.work },
    validationLogic: VALIDATION,
    onSubmit: () => goTo(2),
  });
  const contact = useAppForm({
    defaultValues: { name: "", phone: "", email: "", postalCode: "", city: "", street: "" },
    validators: { onDynamic: schemas.contact },
    validationLogic: VALIDATION,
    onSubmit: async ({ value }) => {
      await send
        .mutateAsync({
          submissionKey,
          ...choice.state.values,
          ...work.state.values,
          ...value,
        })
        .catch(() => undefined);
    },
  });

  const heading = (
    <header className="mt-m mb-xl">
      <div aria-hidden className="mb-l flex gap-s">
        {Array.from({ length: STEPS }, (_, index) => (
          <span
            key={index}
            className={cn("h-1 flex-1 corner-full", index <= step ? "bg-foreground" : "bg-input")}
          />
        ))}
      </div>
      <p className="text-body-m text-muted-foreground">
        {t("step", { step: step + 1, total: STEPS })}
      </p>
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="storefront-heading mt-xs text-body-xxl text-balance outline-none lg:text-display-s"
      >
        {t(`steps.${step === 0 ? "choice" : step === 1 ? "work" : "contact"}`)}
      </h1>
    </header>
  );

  const actions = (submit: ReactNode) => (
    <div className="mt-m flex flex-col-reverse gap-m sm:flex-row sm:justify-between">
      {step > 0 ? (
        <Button
          type="button"
          size="xl"
          variant="ghost"
          className={BUTTON_CLASS_NAME}
          disabled={send.isPending}
          onClick={() => goTo(step - 1)}
        >
          <ArrowLeftIcon data-slot="icon" />
          {tCommon("back")}
        </Button>
      ) : null}
      {submit}
    </div>
  );
  const next = (
    <Button type="submit" size="xl" className={BUTTON_CLASS_NAME}>
      {tCommon("next")}
    </Button>
  );

  if (step === 0) {
    return (
      <choice.AppForm>
        {heading}
        <choice.Form formName="service-request-choice" className="flex flex-col gap-l" noValidate>
          <choice.Field name="serviceIds">
            {(field) => (
              <Field invalid={field.state.meta.errors.length > 0} className="grid gap-m">
                <p className="text-body-m text-muted-foreground">{t("choiceHint")}</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {services.map((service) => (
                    <label
                      key={service.id}
                      className="flex min-h-18 cursor-pointer items-center gap-m rounded-[6px] border border-border px-l py-m text-body-l font-semibold hover:border-foreground has-data-checked:border-foreground has-data-checked:inset-ring has-data-checked:inset-ring-foreground"
                    >
                      <CategoryIcon icon={service.icon} className="size-10 shrink-0" />
                      <span className="min-w-0 flex-1 hyphens-auto [overflow-wrap:anywhere]">
                        {service.name}
                      </span>
                      <Checkbox
                        checked={field.state.value.includes(service.id)}
                        onCheckedChange={(checked) =>
                          field.handleChange((ids) =>
                            checked ? [...ids, service.id] : ids.filter((id) => id !== service.id),
                          )
                        }
                      />
                    </label>
                  ))}
                </div>
                <FieldError>
                  {field.state.meta.errors.length > 0
                    ? getFieldError(field.state.meta.errors[0])
                    : null}
                </FieldError>
              </Field>
            )}
          </choice.Field>
          {actions(<span className="sm:ms-auto">{next}</span>)}
        </choice.Form>
      </choice.AppForm>
    );
  }

  if (step === 1) {
    return (
      <work.AppForm>
        {heading}
        <work.Form formName="service-request-work" className="flex flex-col gap-xl" noValidate>
          <work.AppField name="message">
            {(field) => (
              <field.Textarea
                label={t("message")}
                rows={6}
                maxLength={SERVICE_REQUEST_MESSAGE_MAX}
                placeholder={t("messagePlaceholder")}
                className="text-body-l"
              />
            )}
          </work.AppField>
          <ServiceRequestPhotos photos={photos} onChange={setPhotos} />
          <work.Field name="urgency">
            {(field) => (
              <div className="grid gap-m">
                <p id="service-request-urgency" className="text-body-m font-medium">
                  {t("urgency")}
                </p>
                <RadioCardGroup
                  density="row"
                  columns={3}
                  aria-labelledby="service-request-urgency"
                  value={field.state.value}
                  onValueChange={(value) => field.handleChange(value)}
                >
                  {SERVICE_REQUEST_URGENCIES.map((urgency) => (
                    <RadioCard key={urgency} value={urgency} className="min-h-12">
                      <RadioCardTitle>{t(`urgencies.${urgency}`)}</RadioCardTitle>
                    </RadioCard>
                  ))}
                </RadioCardGroup>
              </div>
            )}
          </work.Field>
          <work.Subscribe selector={(state) => state.values.urgency}>
            {(urgency) =>
              urgency === "date" ? (
                <work.AppField name="wishedDate">
                  {(field) => (
                    <field.Input
                      type="date"
                      min={today}
                      label={t("wishedDate")}
                      className={FIELD_CLASS_NAME}
                    />
                  )}
                </work.AppField>
              ) : null
            }
          </work.Subscribe>
          {actions(next)}
        </work.Form>
      </work.AppForm>
    );
  }

  return (
    <contact.AppForm>
      {heading}
      <contact.Form formName="service-request-contact" className="flex flex-col gap-xl" noValidate>
        {send.error ? (
          <Alert variant="error">
            <AlertCircleIcon />
            <AlertDescription>
              {t(
                `errors.${send.error instanceof ServiceRequestFailure ? send.error.code : "generic"}`,
              )}
            </AlertDescription>
          </Alert>
        ) : null}
        <contact.AppField name="name">
          {(field) => (
            <field.Input label={t("name")} autoComplete="name" className={FIELD_CLASS_NAME} />
          )}
        </contact.AppField>
        <div className="grid items-start gap-x-xl gap-y-l sm:grid-cols-2">
          <p className="text-body-m text-muted-foreground sm:col-span-2">{t("contactHint")}</p>
          <contact.AppField name="phone">
            {(field) => (
              <field.Input
                label={t("phone")}
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                className={FIELD_CLASS_NAME}
              />
            )}
          </contact.AppField>
          <contact.AppField name="email">
            {(field) => (
              <field.Input
                label={t("email")}
                type="email"
                inputMode="email"
                autoComplete="email"
                className={FIELD_CLASS_NAME}
              />
            )}
          </contact.AppField>
        </div>
        <div className="grid items-start gap-xl grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <contact.AppField name="postalCode">
            {(field) => (
              <field.Input
                label={t("postalCode")}
                autoComplete="postal-code"
                className={FIELD_CLASS_NAME}
              />
            )}
          </contact.AppField>
          <contact.AppField name="city">
            {(field) => (
              <field.Input
                label={t("city")}
                autoComplete="address-level2"
                className={FIELD_CLASS_NAME}
              />
            )}
          </contact.AppField>
        </div>
        <contact.AppField name="street">
          {(field) => (
            <field.Input
              label={`${t("street")} (${tCommon("optional")})`}
              autoComplete="street-address"
              className={FIELD_CLASS_NAME}
            />
          )}
        </contact.AppField>

        {/* Honeypot: hidden from people and from screen readers; bots fill it. */}
        <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
          <label htmlFor="service-request-website">Website</label>
          <input
            id="service-request-website"
            name="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(event) => setWebsite(event.target.value)}
          />
        </div>

        <p className="text-body-m text-muted-foreground">
          {t.rich("privacy", {
            name: storeName,
            link: (chunks) => (
              <StorefrontLink
                href="/privacy"
                target="_blank"
                className="font-medium text-foreground underline underline-offset-4"
              >
                {chunks}
              </StorefrontLink>
            ),
          })}
        </p>
        {actions(
          <Button
            type="submit"
            size="xl"
            className={BUTTON_CLASS_NAME}
            // Stays pending until the confirmation page shows.
            isPending={send.isPending || send.isSuccess}
            pendingContent={t("sending")}
          >
            {t("send")}
          </Button>,
        )}
      </contact.Form>
    </contact.AppForm>
  );
};
