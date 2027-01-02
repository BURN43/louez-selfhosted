"use client";

import { useState } from "react";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  EMAIL_TEMPLATE_KEYS,
  emailTemplate,
  type CustomerNotificationEventType,
  type CustomerNotificationSettings,
  type EmailTemplateKey,
} from "@louez/types";
import { useMutation } from "@tanstack/react-query";
import { ArrowLeft, ChevronRight, Palette } from "lucide-react";
import { useTranslations } from "next-intl";

import { Alert, AlertDescription, Button, Skeleton, Switch, toastManager } from "@louez/ui";
import { WarningIcon } from "@louez/ui/icons";
import { cn } from "@louez/utils";

import { SettingsPageShell } from "@/components/dashboard/settings-page-shell";
import type { EmailLocale } from "@/lib/email/i18n";
import { emailDesignOf } from "@/lib/email/look";
import type { EmailItem } from "@/lib/email/templates/components";
import type { CustomerNotificationPreviewInput } from "@/lib/email/util.customer-notification-preview";
import { apiErrorText } from "@/lib/orpc/errors";
import { orpc } from "@/lib/orpc/react";

import { EmailDesignSheet } from "./email-design-sheet";

// The editor is heavy, and the list shows without it.
const EmailWorkspace = dynamic(
  () => import("./email-workspace").then((module) => module.EmailWorkspace),
  { ssr: false, loading: () => <Skeleton className="h-96 w-full corner-m" /> },
);

export type EditedStore = CustomerNotificationPreviewInput["store"];

interface CustomerEmailsSettingsProps {
  /** The e-mail the address names: on a phone the page is the list until one is opened. */
  opened: EmailTemplateKey | null;
  store: EditedStore;
  settings: CustomerNotificationSettings;
  items: EmailItem[];
  locale: EmailLocale;
  languageName: string;
  /** Whether the instance sends e-mail; `toSetUp` when this member may set it up. */
  delivery: "ready" | "toSetUp" | "missing";
}

const PAGE = "/dashboard/settings/emails";

/** The e-mails the store's customers get: which ones go out, and what each says. */
export const CustomerEmailsSettings = ({
  opened,
  store,
  settings,
  items,
  locale,
  languageName,
  delivery,
}: CustomerEmailsSettingsProps) => {
  const t = useTranslations("dashboard.settings.customerEmails");
  const [design, setDesign] = useState(emailDesignOf(store));
  const [isDesigning, setIsDesigning] = useState(false);
  const shown = opened ?? EMAIL_TEMPLATE_KEYS[0]!;
  const styled = { ...store, emailSettings: { ...store.emailSettings, design } };

  return (
    <SettingsPageShell
      title={t("title")}
      description={t("description")}
      width="wide"
      actions={
        <Button
          type="button"
          variant="outline"
          className={cn("max-md:min-h-11", opened && "max-lg:hidden")}
          onClick={() => setIsDesigning(true)}
        >
          <Palette aria-hidden />
          {t("design.button")}
        </Button>
      }
    >
      {delivery !== "ready" && (
        <Alert>
          <WarningIcon className="size-4" />
          <AlertDescription className="block">
            {t("noDelivery")}{" "}
            {delivery === "toSetUp" && (
              <Link
                href="/dashboard/settings/email-delivery"
                className="font-medium text-foreground underline underline-offset-4"
              >
                {t("setUpDelivery")}
              </Link>
            )}
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-xl lg:grid-cols-[15rem_minmax(0,1fr)]">
        <nav aria-label={t("title")} className={cn("space-y-l", opened && "max-lg:hidden")}>
          {(["automatically", "byHand"] as const).map((sent) => (
            <section key={sent}>
              <h3 className="mb-xs px-m text-body-s text-muted-foreground">{t(`sent.${sent}`)}</h3>
              <ul>
                {EMAIL_TEMPLATE_KEYS.filter((key) => emailTemplate(key).sent === sent).map(
                  (key) => (
                    <li
                      key={key}
                      className={cn(
                        "flex items-center gap-s corner-s pe-m",
                        key === shown ? "lg:bg-accent" : "hover:bg-accent/60",
                      )}
                    >
                      <Link
                        href={`${PAGE}?mail=${key}`}
                        aria-current={key === shown ? "page" : undefined}
                        className="flex min-h-11 min-w-0 flex-1 items-center ps-m text-body-m lg:min-h-9"
                      >
                        <span className="truncate">{t(`emails.${key}.name`)}</span>
                      </Link>
                      {sent === "automatically" ? (
                        <EmailSwitch
                          event={key as CustomerNotificationEventType}
                          name={t(`emails.${key}.name`)}
                          settings={settings}
                        />
                      ) : null}
                      <ChevronRight
                        className="size-4 shrink-0 text-muted-foreground lg:hidden"
                        aria-hidden
                      />
                    </li>
                  ),
                )}
              </ul>
            </section>
          ))}
        </nav>

        <div className={cn("min-w-0", !opened && "max-lg:hidden")}>
          <Link
            href={PAGE}
            className="mb-m inline-flex min-h-11 items-center gap-s text-body-m text-muted-foreground lg:hidden"
          >
            <ArrowLeft className="size-4" aria-hidden />
            {t("allEmails")}
          </Link>
          <EmailWorkspace
            key={shown}
            template={shown}
            store={styled}
            saved={settings.templates?.[shown]}
            items={items}
            locale={locale}
            languageName={languageName}
            canSend={delivery === "ready"}
          />
        </div>
      </div>

      <EmailDesignSheet
        open={isDesigning}
        onOpenChange={setIsDesigning}
        saved={emailDesignOf(store)}
        storeColor={store.theme?.primaryColor}
        onPreview={setDesign}
      />
    </SettingsPageShell>
  );
};

interface EmailSwitchProps {
  event: CustomerNotificationEventType;
  name: string;
  settings: CustomerNotificationSettings;
}

/** Whether an automatic e-mail goes out, saved at once. */
const EmailSwitch = ({ event, name, settings }: EmailSwitchProps) => {
  const t = useTranslations("dashboard.settings.customerEmails");
  const tErrors = useTranslations("errors");
  const router = useRouter();
  const [isOn, setIsOn] = useState(settings[event].enabled && settings[event].email);
  const update = useMutation(
    orpc.dashboard.notifications.updateCustomerPreference.mutationOptions(),
  );

  const handleChange = (enabled: boolean) => {
    setIsOn(enabled);
    update.mutate(
      { eventType: event, channel: "email", enabled },
      {
        onSuccess: () => router.refresh(),
        onError: (error) => {
          setIsOn(!enabled);
          toastManager.add({ title: apiErrorText(error, tErrors), type: "error" });
        },
      },
    );
  };

  return (
    <Switch
      checked={isOn}
      onCheckedChange={handleChange}
      disabled={update.isPending}
      aria-label={t("sendThis", { email: name })}
    />
  );
};
