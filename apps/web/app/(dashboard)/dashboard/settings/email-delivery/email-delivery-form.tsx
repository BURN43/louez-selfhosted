"use client";

import { type FormEvent, type ReactNode, useId, useState } from "react";

import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import {
  Alert,
  AlertDescription,
  Button,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toastManager,
} from "@louez/ui";

import { SettingsSection } from "@/components/dashboard/settings-section";
import { apiErrorText } from "@/lib/orpc/errors";
import { orpc } from "@/lib/orpc/react";

import {
  EMAIL_PROVIDERS,
  type EmailProviderId,
  isEmailProviderId,
  providerIdOfHost,
  providerOf,
} from "./util.email-providers";

export interface SavedEmailDelivery {
  host: string;
  port: number;
  username: string;
  fromName: string;
  fromAddress: string;
}

interface EmailDeliveryFormProps {
  saved: SavedEmailDelivery | null;
  defaultName: string;
  defaultAddress: string;
  onRemove?: () => void;
}

const FormField = ({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  children: ReactNode;
}) => (
  <div className="flex min-w-0 flex-col gap-m">
    <Label htmlFor={id}>{label}</Label>
    {children}
    {hint ? <p className="text-body-s text-muted-foreground">{hint}</p> : null}
  </div>
);

/**
 * The mail account the instance sends with. A known provider asks for three
 * things only: a name, the address and its password. The server data shows
 * for any other provider.
 */
export const EmailDeliveryForm = ({
  saved,
  defaultName,
  defaultAddress,
  onRemove,
}: EmailDeliveryFormProps) => {
  const t = useTranslations("dashboard.settings.emailDelivery");
  const tErrors = useTranslations("errors");
  const router = useRouter();
  const id = useId();
  const [provider, setProvider] = useState<EmailProviderId>(
    saved ? providerIdOfHost(saved.host) : "ionos",
  );
  const [form, setForm] = useState({
    fromName: saved?.fromName ?? defaultName,
    fromAddress: saved?.fromAddress ?? defaultAddress,
    host: saved?.host ?? "",
    port: String(saved?.port ?? 587),
    username: saved?.username ?? "",
    password: "",
  });
  const save = useMutation(orpc.dashboard.emailDelivery.save.mutationOptions());
  const set = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }));

  const preset = providerOf(provider);
  const isOther = provider === "other";
  const values = {
    fromName: form.fromName,
    fromAddress: form.fromAddress.trim(),
    host: isOther ? form.host.trim().toLowerCase() : preset.host,
    port: isOther ? Number(form.port) : preset.port,
    // The known providers all sign in with the whole address.
    username: isOther ? form.username.trim() || form.fromAddress.trim() : form.fromAddress.trim(),
    password: form.password,
  };
  const keepsPassword = saved?.host === values.host && saved.username === values.username;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(values, {
      onSuccess: () => {
        toastManager.add({ title: t("saved"), type: "success" });
        set({ password: "" });
        router.refresh();
      },
      onError: (error) =>
        toastManager.add({
          title: apiErrorText(error, tErrors, "emailDelivery.unknown"),
          type: "error",
        }),
    });
  };

  return (
    <SettingsSection
      title={saved ? t("account") : t("setUp")}
      description={t("accountDescription")}
    >
      <form className="flex max-w-xl flex-col gap-xl" onSubmit={handleSubmit}>
        <FormField id={`${id}-provider`} label={t("provider")}>
          <Select
            value={provider}
            onValueChange={(next) => {
              if (isEmailProviderId(next)) setProvider(next);
            }}
          >
            <SelectTrigger id={`${id}-provider`} className="min-h-11">
              <SelectValue>{preset.label ?? t("otherProvider")}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {EMAIL_PROVIDERS.map((option) => (
                <SelectItem key={option.id} value={option.id} className="min-h-11 sm:min-h-9">
                  {option.label ?? t("otherProvider")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>

        {provider === "microsoft" || provider === "gmail" ? (
          <Alert>
            <AlertDescription>{t(`notes.${provider}`)}</AlertDescription>
          </Alert>
        ) : null}

        <FormField id={`${id}-name`} label={t("fromName")} hint={t("fromNameHint")}>
          <Input
            id={`${id}-name`}
            required
            maxLength={255}
            pattern='[^"<>]*'
            autoComplete="organization"
            value={form.fromName}
            onChange={(event) => set({ fromName: event.target.value })}
          />
        </FormField>

        <FormField id={`${id}-address`} label={t("fromAddress")}>
          <Input
            id={`${id}-address`}
            required
            type="email"
            maxLength={255}
            autoComplete="email"
            value={form.fromAddress}
            onChange={(event) => set({ fromAddress: event.target.value })}
          />
        </FormField>

        {isOther ? (
          <>
            <div className="grid gap-xl sm:grid-cols-[1fr_8rem]">
              <FormField id={`${id}-host`} label={t("host")}>
                <Input
                  id={`${id}-host`}
                  required
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="smtp.example.com"
                  value={form.host}
                  onChange={(event) => set({ host: event.target.value })}
                />
              </FormField>
              <FormField id={`${id}-port`} label={t("port")}>
                <Input
                  id={`${id}-port`}
                  required
                  inputMode="numeric"
                  pattern="[0-9]{2,5}"
                  value={form.port}
                  onChange={(event) => set({ port: event.target.value })}
                />
              </FormField>
            </div>
            <FormField id={`${id}-user`} label={t("username")} hint={t("usernameHint")}>
              <Input
                id={`${id}-user`}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                autoComplete="off"
                value={form.username}
                onChange={(event) => set({ username: event.target.value })}
              />
            </FormField>
          </>
        ) : null}

        <FormField
          id={`${id}-password`}
          label={provider === "gmail" ? t("appPassword") : t("password")}
          hint={keepsPassword ? t("passwordKept") : t("passwordHint")}
        >
          <Input
            id={`${id}-password`}
            type="password"
            required={!keepsPassword}
            maxLength={500}
            autoComplete="new-password"
            value={form.password}
            onChange={(event) => set({ password: event.target.value })}
          />
        </FormField>

        <div className="flex flex-col-reverse gap-m sm:flex-row sm:items-center">
          <Button type="submit" className="min-h-11" isPending={save.isPending}>
            {t("save")}
          </Button>
          {onRemove ? (
            <Button type="button" variant="ghost" className="min-h-11" onClick={onRemove}>
              {t("remove")}
            </Button>
          ) : null}
        </div>
      </form>
    </SettingsSection>
  );
};
