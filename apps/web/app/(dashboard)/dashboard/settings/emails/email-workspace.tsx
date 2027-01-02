"use client";

import { useMemo, useState } from "react";

import { useRouter } from "next/navigation";
import type {
  CustomerNotificationEventType,
  CustomerNotificationTemplate,
  EmailTemplateKey,
} from "@louez/types";
import { useMutation } from "@tanstack/react-query";
import { Monitor, Send, Smartphone } from "lucide-react";
import { useTranslations } from "next-intl";

import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
  toastManager,
} from "@louez/ui";
import { SegmentedControl, SegmentedControlItem } from "@louez/ui/components/segmented-control";

import { FloatingSaveBar } from "@/components/dashboard/floating-save-bar";
import type { EmailLocale } from "@/lib/email/i18n";
import { emailLogoOf } from "@/lib/email/look";
import type { EmailItem } from "@/lib/email/templates/components";
import { sampleCustomerEmail } from "@/lib/email/util.customer-notification-preview";
import {
  mergeTemplateWithLegacy,
  storeEmailContent,
} from "@/lib/notifications/util.customer-email-content";
import { apiErrorText } from "@/lib/orpc/errors";
import { orpc } from "@/lib/orpc/react";

import type { EditedStore } from "./customer-emails-settings";
import { EmailEditor } from "./email-editor";
import { currentEmail } from "./util.email-draft";

interface EmailWorkspaceProps {
  template: EmailTemplateKey;
  store: EditedStore;
  saved: CustomerNotificationTemplate | undefined;
  items: EmailItem[];
  locale: EmailLocale;
  languageName: string;
  canSend: boolean;
}

/** One e-mail of the store: when it goes out, how it reads, and its tools. */
export const EmailWorkspace = ({
  template,
  store,
  saved,
  items,
  locale,
  languageName,
  canSend,
}: EmailWorkspaceProps) => {
  const t = useTranslations("dashboard.settings.customerEmails");
  const tCommon = useTranslations("common");
  const tErrors = useTranslations("errors");
  const router = useRouter();
  const content =
    template === "documents"
      ? storeEmailContent(saved, locale)
      : mergeTemplateWithLegacy(
          template satisfies CustomerNotificationEventType,
          saved,
          store.emailSettings,
          locale,
        );
  const [base, setBase] = useState(() => currentEmail(template, locale, content));
  const [draft, setDraft] = useState(base);
  // A new number opens the editor afresh: after "cancel" and after the reset.
  const [opening, setOpening] = useState(0);
  const [isChanged, setIsChanged] = useState(
    Boolean(content?.document || content?.subject || content?.message || content?.greeting),
  );
  const [width, setWidth] = useState<"computer" | "phone">("computer");
  const [isResetting, setIsResetting] = useState(false);

  const save = useMutation(orpc.dashboard.customerEmails.save.mutationOptions());
  const reset = useMutation(orpc.dashboard.customerEmails.reset.mutationOptions());
  const sendSample = useMutation(orpc.dashboard.customerEmails.sendSample.mutationOptions());

  const sample = useMemo(
    () =>
      sampleCustomerEmail(template, {
        store: { ...store, logoUrl: emailLogoOf(store) },
        content: undefined,
        items,
        locale,
      }).props,
    [template, store, items, locale],
  );
  const isDirty = JSON.stringify(draft) !== JSON.stringify(base);
  const input = { template, email: { locale, ...draft } };

  const showError = (error: unknown) =>
    toastManager.add({ title: apiErrorText(error, tErrors), type: "error" });
  const open = (email: typeof base) => {
    setBase(email);
    setDraft(email);
    setOpening((count) => count + 1);
  };

  const handleSave = () => {
    if (!draft.subject) {
      toastManager.add({ title: t("subjectMissing"), type: "error" });
      return;
    }
    save.mutate(input, {
      onSuccess: () => {
        setBase(draft);
        setIsChanged(true);
        toastManager.add({ title: t("saved"), type: "success" });
        router.refresh();
      },
      onError: showError,
    });
  };

  const handleReset = () =>
    reset.mutate(
      { template },
      {
        onSuccess: () => {
          setIsResetting(false);
          setIsChanged(false);
          open(currentEmail(template, locale, undefined));
          router.refresh();
        },
        onError: showError,
      },
    );

  const handleSample = () =>
    sendSample.mutate(input, {
      onSuccess: ({ to }) =>
        toastManager.add({ title: t("sampleSent", { email: to }), type: "success" }),
      onError: showError,
    });

  return (
    <div className="space-y-l">
      <div className="flex flex-wrap items-end justify-between gap-m">
        <div className="min-w-0 flex-1 basis-64">
          <h3 className="text-body-l font-medium">{t(`emails.${template}.name`)}</h3>
          <p className="text-body-m text-muted-foreground">{t(`emails.${template}.when`)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-s">
          <SegmentedControl
            value={width}
            onValueChange={(value) => setWidth(value as typeof width)}
            aria-label={t("width")}
            className="max-md:hidden"
          >
            <SegmentedControlItem value="computer">
              <Monitor aria-hidden />
              {t("computer")}
            </SegmentedControlItem>
            <SegmentedControlItem value="phone">
              <Smartphone aria-hidden />
              {t("phone")}
            </SegmentedControlItem>
          </SegmentedControl>
          {canSend && (
            <Button
              type="button"
              variant="outline"
              className="max-md:min-h-11"
              disabled={sendSample.isPending || !draft.subject}
              onClick={handleSample}
            >
              <Send aria-hidden />
              {t("sendSample")}
            </Button>
          )}
        </div>
      </div>

      <EmailEditor
        key={opening}
        template={template}
        initial={base}
        sample={sample}
        design={store.emailSettings?.design}
        narrow={width === "phone"}
        onChange={setDraft}
      />

      <div className="flex flex-wrap items-center justify-between gap-m">
        <p className="max-w-prose text-body-s text-muted-foreground">
          {t("languageNote", { language: languageName })}
        </p>
        {isChanged && (
          <Button
            type="button"
            variant="ghost"
            className="max-md:min-h-11"
            onClick={() => setIsResetting(true)}
          >
            {t("reset")}
          </Button>
        )}
      </div>

      <FloatingSaveBar
        isDirty={isDirty}
        isLoading={save.isPending}
        onReset={() => open(base)}
        onSubmit={handleSave}
      />

      <AlertDialog open={isResetting} onOpenChange={setIsResetting}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("resetTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("resetText")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="outline" />}>
              {tCommon("cancel")}
            </AlertDialogClose>
            <Button variant="destructive" disabled={reset.isPending} onClick={handleReset}>
              {t("reset")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
