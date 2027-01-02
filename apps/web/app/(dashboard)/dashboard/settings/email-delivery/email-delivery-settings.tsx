"use client";

import { useState } from "react";

import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import {
  Alert,
  AlertDescription,
  AlertTitle,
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

import { SettingsPageShell } from "@/components/dashboard/settings-page-shell";
import { SettingsRow, SettingsSection } from "@/components/dashboard/settings-section";
import { apiErrorText } from "@/lib/orpc/errors";
import { orpc } from "@/lib/orpc/react";

import { EmailDeliveryForm, type SavedEmailDelivery } from "./email-delivery-form";

interface EmailDeliverySettingsProps {
  managedByServer: { host: string; from: string } | null;
  saved: SavedEmailDelivery | null;
  canStorePassword: boolean;
  defaultName: string;
  defaultAddress: string;
}

/** How the instance sends its e-mail: where it stands, a test message, and the account it uses. */
export const EmailDeliverySettings = ({
  managedByServer,
  saved,
  canStorePassword,
  defaultName,
  defaultAddress,
}: EmailDeliverySettingsProps) => {
  const t = useTranslations("dashboard.settings.emailDelivery");
  const tCommon = useTranslations("common");
  const tErrors = useTranslations("errors");
  const router = useRouter();
  const [isRemoving, setIsRemoving] = useState(false);
  const sendTest = useMutation(orpc.dashboard.emailDelivery.sendTest.mutationOptions());
  const remove = useMutation(orpc.dashboard.emailDelivery.remove.mutationOptions());

  const showError = (error: unknown) =>
    toastManager.add({ title: apiErrorText(error, tErrors), type: "error" });

  const active = managedByServer
    ? { from: managedByServer.from.replaceAll('"', ""), host: managedByServer.host }
    : saved
      ? { from: `${saved.fromName} <${saved.fromAddress}>`, host: saved.host }
      : null;

  const handleTest = () =>
    sendTest.mutate(
      {},
      {
        onSuccess: ({ to }) =>
          toastManager.add({ title: t("testSent", { email: to }), type: "success" }),
        onError: showError,
      },
    );

  const handleRemove = () =>
    remove.mutate(
      {},
      {
        onSuccess: () => {
          setIsRemoving(false);
          router.refresh();
        },
        onError: showError,
      },
    );

  return (
    <SettingsPageShell title={t("title")} description={t("description")}>
      {active ? (
        <SettingsSection>
          <SettingsRow
            label={t("active")}
            description={
              <span className="[overflow-wrap:anywhere]">
                {active.from}
                <br />
                {t("via", { host: active.host })}
              </span>
            }
            control={
              <Button
                variant="outline"
                className="min-h-11 w-full sm:min-h-9"
                isPending={sendTest.isPending}
                onClick={handleTest}
              >
                {t("sendTest")}
              </Button>
            }
          />
        </SettingsSection>
      ) : (
        <Alert>
          <AlertTitle>{t("inactive")}</AlertTitle>
          <AlertDescription>{t("inactiveDescription")}</AlertDescription>
        </Alert>
      )}

      {managedByServer ? (
        <Alert>
          <AlertDescription>{t("managedByServer")}</AlertDescription>
        </Alert>
      ) : canStorePassword ? (
        <EmailDeliveryForm
          key={saved ? `${saved.host}/${saved.username}` : "new"}
          saved={saved}
          defaultName={defaultName}
          defaultAddress={defaultAddress}
          onRemove={saved ? () => setIsRemoving(true) : undefined}
        />
      ) : (
        <Alert>
          <AlertTitle>{t("keyMissing")}</AlertTitle>
          <AlertDescription>{t("keyMissingDescription")}</AlertDescription>
        </Alert>
      )}

      <AlertDialog open={isRemoving} onOpenChange={setIsRemoving}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("removeTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("removeDescription")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter variant="stacked">
            <AlertDialogClose render={<Button variant="ghost" size="lg" />}>
              {tCommon("cancel")}
            </AlertDialogClose>
            <Button
              variant="destructive"
              size="xl"
              isPending={remove.isPending}
              onClick={handleRemove}
            >
              {t("remove")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SettingsPageShell>
  );
};
