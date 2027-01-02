import { redirect } from "next/navigation";

import { smtpFromEnv } from "@louez/email";

import { env } from "@/env";
import { isEmailDeliveryEditable } from "@/lib/email/delivery-access";
import { readSavedSmtp } from "@/lib/email/stored-smtp";
import { isCurrentUserPlatformAdmin } from "@/lib/platform-admin";
import { getCurrentStore } from "@/lib/store-context";

import { EmailDeliverySettings } from "./email-delivery-settings";

// TODO: Cache Components adoption. Refactor this route so this opt-out can be removed.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export default async function EmailDeliveryPage() {
  const store = await getCurrentStore();
  if (!store) redirect("/onboarding");
  if (!isEmailDeliveryEditable(await isCurrentUserPlatformAdmin())) redirect("/dashboard/settings");

  const fromEnv = smtpFromEnv();
  return (
    <EmailDeliverySettings
      // Never the password, nor whether it reads: only what the form shows.
      managedByServer={fromEnv ? { host: fromEnv.host, from: fromEnv.from } : null}
      saved={fromEnv ? null : await readSavedSmtp()}
      canStorePassword={Boolean(env.INTEGRATION_ENCRYPTION_KEY)}
      defaultName={store.name}
      defaultAddress={store.email ?? ""}
    />
  );
}
